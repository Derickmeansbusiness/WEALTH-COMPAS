/**
 * Durable, offline-first synchronisation engine.
 *
 * Local writes are queued by the repo layer (db.syncQueue) whenever cloud sync is enabled.
 * pushQueue() uploads them; pull() downloads changes newer than a per-table cursor.
 * Rules: last-writer-wins by updatedAt; deletes are tombstones; a local record with unsent
 * changes is never overwritten by an older remote copy (the conflict is recorded instead).
 * The engine talks to the server through the narrow RemoteStore interface so it can be tested
 * against an in-memory store.
 */
import { db as defaultDb, type WealthCompassDB } from '@/db/schema';
import type { BaseRecord, SyncQueueItem } from '@/db/types';
import { nowISO } from '@/lib/dates';
import { getSupabase, isCloudConfigured, getSession } from './supabase';

export interface RemoteRow { id: string; data: unknown; updated_at: string; deleted_at: string | null }
export interface RemoteStore {
  upsertRows(table: string, rows: RemoteRow[]): Promise<void>;
  fetchSince(table: string, cursor: string | null): Promise<RemoteRow[]>;
  deleteAll(table: string): Promise<void>;
  /** The authenticated user's id (used as the profile row id). */
  userId(): Promise<string | null>;
}

export const SYNC_TABLES = [
  'profile', 'accounts', 'categories', 'transactions', 'budgets', 'goals', 'goalContributions', 'investments', 'investmentValuations',
  'assets', 'liabilities', 'projects', 'recurringRules', 'reminders', 'currencyRates', 'snapshots', 'scenarios',
] as const;
export type SyncTableName = (typeof SYNC_TABLES)[number];

const TABLE_MAP: Record<SyncTableName, string> = {
  profile: 'profiles', accounts: 'accounts', categories: 'categories', transactions: 'transactions', budgets: 'budgets', goals: 'goals',
  goalContributions: 'goal_contributions', investments: 'investments', investmentValuations: 'investment_valuations', assets: 'assets',
  liabilities: 'liabilities', projects: 'projects', recurringRules: 'recurring_rules', reminders: 'reminders', currencyRates: 'currency_rates',
  snapshots: 'snapshots', scenarios: 'scenarios',
};
export const toRemoteTable = (t: string) => TABLE_MAP[t as SyncTableName] ?? t;

export interface ConflictEntry { table: string; id: string; localUpdatedAt: string; remoteUpdatedAt: string; at: string }

/** Real RemoteStore backed by Supabase. */
export function supabaseStore(): RemoteStore {
  return {
    async upsertRows(table, rows) {
      const { error } = await getSupabase().from(table).upsert(rows, { onConflict: 'id' });
      if (error) throw new Error(error.message);
    },
    async fetchSince(table, cursor) {
      let q = getSupabase().from(table).select('id,data,updated_at,deleted_at').order('updated_at', { ascending: true }).limit(1000);
      if (cursor) q = q.gt('updated_at', cursor);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as RemoteRow[];
    },
    async deleteAll(table) {
      const uid = await this.userId();
      if (!uid) throw new Error('Not signed in.');
      const { error } = await getSupabase().from(table).delete().eq('user_id', uid);
      if (error) throw new Error(error.message);
    },
    async userId() {
      const s = await getSession();
      return s?.user.id ?? null;
    },
  };
}

const meta = {
  async get(db: WealthCompassDB, key: string) { return (await db.syncMeta.get(key))?.value ?? null; },
  async set(db: WealthCompassDB, key: string, value: string) { await db.syncMeta.put({ key, value }); },
};

export async function isCloudEnabled(db = defaultDb): Promise<boolean> {
  return (await meta.get(db, 'cloudEnabled')) === '1';
}

function queueKey(item: SyncQueueItem) { return `${item.table}:${item.recordId}`; }

/** Uploads the queue in order, batched per table. Returns the number of items acknowledged by the server. */
export async function pushQueue(store: RemoteStore, db = defaultDb): Promise<number> {
  const items = await db.syncQueue.orderBy('id').toArray();
  if (items.length === 0) return 0;
  const uid = await store.userId();
  if (!uid) throw new Error('Not signed in.');
  // Collapse to the latest op per record, preserving first-seen order of tables.
  const latest = new Map<string, SyncQueueItem>();
  for (const it of items) latest.set(queueKey(it), it);
  const byTable = new Map<string, SyncQueueItem[]>();
  for (const it of latest.values()) {
    if (!byTable.has(it.table)) byTable.set(it.table, []);
    byTable.get(it.table)!.push(it);
  }
  let acked = 0;
  for (const [table, list] of byTable) {
    const rows: RemoteRow[] = list.map((it) => {
      const p = it.payload as Partial<BaseRecord> & Record<string, unknown>;
      const id = table === 'profile' ? uid : it.recordId;
      if (it.op === 'delete') return { id, data: { id: it.recordId, deletedAt: p.deletedAt ?? nowISO() }, updated_at: String(p.deletedAt ?? nowISO()), deleted_at: String(p.deletedAt ?? nowISO()) };
      return { id, data: p, updated_at: String(p.updatedAt ?? nowISO()), deleted_at: null };
    });
    try {
      await store.upsertRows(toRemoteTable(table), rows);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const ids = items.filter((i) => i.table === table).map((i) => i.id!).filter((x) => x != null);
      await db.transaction('rw', [db.syncQueue, db.syncMeta], async () => {
        for (const id of ids) {
          const cur = await db.syncQueue.get(id);
          if (cur) await db.syncQueue.update(id, { attempts: (cur.attempts ?? 0) + 1, lastError: msg });
        }
        await meta.set(db, 'lastSyncError', msg);
      });
      throw e;
    }
    // Acknowledged: clear the queue items for this table and mark records synced.
    const ids = items.filter((i) => i.table === table).map((i) => i.id!).filter((x) => x != null);
    await db.transaction('rw', [db.syncQueue, db.table(table)], async () => {
      await db.syncQueue.bulkDelete(ids);
      for (const it of list) {
        if (it.op !== 'upsert') continue;
        const key = table === 'profile' ? 'me' : it.recordId;
        const rec = await db.table(table).get(key);
        if (rec && typeof rec === 'object' && (rec as BaseRecord).updatedAt === (it.payload as BaseRecord).updatedAt) {
          await db.table(table).update(key, { syncStatus: 'synced' });
        }
      }
    });
    acked += list.length;
  }
  return acked;
}

/** Downloads remote changes newer than each table cursor and merges them locally. */
export async function pull(store: RemoteStore, db = defaultDb): Promise<{ applied: number; conflicts: number }> {
  let applied = 0;
  let conflicts = 0;
  const pendingKeys = new Set((await db.syncQueue.toArray()).map(queueKey));
  for (const table of SYNC_TABLES) {
    const remoteTable = toRemoteTable(table);
    const cursorKey = `cursor:${table}`;
    const cursor = await meta.get(db, cursorKey);
    const rows = await store.fetchSince(remoteTable, cursor);
    if (rows.length === 0) continue;
    let maxUpdated = cursor ?? '';
    const newConflicts: ConflictEntry[] = [];
    await db.transaction('rw', [db.table(table), db.syncMeta], async () => {
      for (const row of rows) {
        if (row.updated_at > maxUpdated) maxUpdated = row.updated_at;
        const localKey = table === 'profile' ? 'me' : row.id;
        const local = (await db.table(table).get(localKey)) as (BaseRecord & Record<string, unknown>) | undefined;
        const localUpdated = local?.updatedAt ?? '';
        const remoteUpdated = String((row.data as Partial<BaseRecord> | null)?.updatedAt ?? row.updated_at);
        const hasPending = pendingKeys.has(`${table}:${localKey}`) || pendingKeys.has(`${table}:${row.id}`);
        if (local && (localUpdated > remoteUpdated || (hasPending && localUpdated >= remoteUpdated))) {
          if (hasPending) newConflicts.push({ table, id: localKey, localUpdatedAt: localUpdated, remoteUpdatedAt: remoteUpdated, at: nowISO() });
          continue; // keep newer local
        }
        if (row.deleted_at) {
          if (local) { await db.table(table).delete(localKey); applied++; }
          continue;
        }
        if (table === 'profile') {
          const remote = row.data as Record<string, unknown>;
          const merged = { ...(local ?? {}), ...pick(remote, ['name', 'locale', 'currency', 'profileType', 'priorities', 'monthlyIncomeMinor', 'emergencyMonths', 'notifications', 'onboardingComplete']), id: 'me', updatedAt: remoteUpdated };
          await db.table(table).put(merged);
        } else {
          await db.table(table).put({ ...(row.data as object), id: row.id, syncStatus: 'synced' });
        }
        applied++;
      }
      await meta.set(db, cursorKey, maxUpdated);
      if (newConflicts.length) {
        const existing = JSON.parse((await meta.get(db, 'conflicts')) ?? '[]') as ConflictEntry[];
        await meta.set(db, 'conflicts', JSON.stringify([...existing, ...newConflicts].slice(-50)));
        conflicts += newConflicts.length;
      }
    });
  }
  return { applied, conflicts };
}

function pick<T extends Record<string, unknown>>(obj: T, keys: string[]): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as Partial<T>;
}

/** Enqueue every local record so the first sync uploads the whole device state. */
export async function fullInitialPush(db = defaultDb): Promise<number> {
  let n = 0;
  await db.transaction('rw', [...SYNC_TABLES.map((t) => db.table(t)), db.syncQueue], async () => {
    for (const table of SYNC_TABLES) {
      const rows = (await db.table(table).toArray()) as (BaseRecord & { id: string })[];
      for (const r of rows) {
        await db.syncQueue.add({ table, recordId: r.id, op: 'upsert', payload: r, queuedAt: nowISO(), attempts: 0 });
        n++;
      }
    }
  });
  return n;
}

let running: Promise<SyncResult> | null = null;
export interface SyncResult { ok: boolean; pushed: number; pulled: number; conflicts: number; error?: string; skipped?: 'offline' | 'disabled' | 'unauthenticated' }

export async function syncNow(store?: RemoteStore, db = defaultDb): Promise<SyncResult> {
  if (running) return running;
  running = (async (): Promise<SyncResult> => {
    try {
      if (!(await isCloudEnabled(db))) return { ok: true, pushed: 0, pulled: 0, conflicts: 0, skipped: 'disabled' };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: true, pushed: 0, pulled: 0, conflicts: 0, skipped: 'offline' };
      const s = store ?? (isCloudConfigured() ? supabaseStore() : null);
      if (!s) return { ok: false, pushed: 0, pulled: 0, conflicts: 0, error: 'Cloud sync is not configured.' };
      if (!(await s.userId())) return { ok: true, pushed: 0, pulled: 0, conflicts: 0, skipped: 'unauthenticated' };
      const pushed = await pushQueue(s, db);
      const { applied, conflicts } = await pull(s, db);
      await meta.set(db, 'lastSyncAt', nowISO());
      await meta.set(db, 'lastSyncError', '');
      backoffMs = 0;
      return { ok: true, pushed, pulled: applied, conflicts };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await meta.set(db, 'lastSyncError', msg);
      scheduleRetry();
      return { ok: false, pushed: 0, pulled: 0, conflicts: 0, error: msg };
    } finally {
      running = null;
    }
  })();
  return running;
}

// ---- auto sync -------------------------------------------------------------
let backoffMs = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let intervalTimer: ReturnType<typeof setInterval> | null = null;
let listenersAttached = false;
const onlineHandler = () => { void syncNow(); };

function scheduleRetry() {
  if (retryTimer) return;
  backoffMs = Math.min(backoffMs ? backoffMs * 2 : 5000, 10 * 60 * 1000);
  retryTimer = setTimeout(() => { retryTimer = null; void syncNow(); }, backoffMs);
}

export function startAutoSync(): void {
  if (!isCloudConfigured()) return;
  if (!listenersAttached && typeof window !== 'undefined') {
    window.addEventListener('online', onlineHandler);
    try {
      getSupabase().auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_IN' || evt === 'TOKEN_REFRESHED' || evt === 'INITIAL_SESSION') void syncNow(); });
    } catch { /* not configured */ }
    listenersAttached = true;
  }
  if (!intervalTimer) intervalTimer = setInterval(() => { void syncNow(); }, 2 * 60 * 1000);
  void syncNow();
}
export function stopAutoSync(): void {
  if (intervalTimer) { clearInterval(intervalTimer); intervalTimer = null; }
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  if (listenersAttached && typeof window !== 'undefined') { window.removeEventListener('online', onlineHandler); listenersAttached = false; }
}
export function initSync(): void { startAutoSync(); }

/** Enable cloud sync; the first enable uploads all local records. */
export async function enableCloud(db = defaultDb): Promise<void> {
  const first = (await meta.get(db, 'initialPushDone')) !== '1';
  await meta.set(db, 'cloudEnabled', '1');
  if (first) { await fullInitialPush(db); await meta.set(db, 'initialPushDone', '1'); }
  void syncNow(undefined, db);
}
export async function disableCloud(db = defaultDb): Promise<void> {
  await meta.set(db, 'cloudEnabled', '0');
}
export async function getConflicts(db = defaultDb): Promise<ConflictEntry[]> {
  return JSON.parse((await meta.get(db, 'conflicts')) ?? '[]') as ConflictEntry[];
}
export async function clearConflicts(db = defaultDb): Promise<void> { await meta.set(db, 'conflicts', '[]'); }

/** Deletes every row the user owns on the server and resets cursors so a later re-enable re-uploads. */
export async function deleteCloudData(store?: RemoteStore, db = defaultDb): Promise<void> {
  const s = store ?? supabaseStore();
  for (const table of SYNC_TABLES) await s.deleteAll(toRemoteTable(table));
  await db.transaction('rw', [db.syncMeta, db.syncQueue], async () => {
    for (const table of SYNC_TABLES) await db.syncMeta.delete(`cursor:${table}`);
    await db.syncMeta.delete('initialPushDone');
    await db.syncMeta.put({ key: 'cloudEnabled', value: '0' });
    await db.syncQueue.clear();
  });
}
