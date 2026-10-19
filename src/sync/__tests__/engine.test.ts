import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb, type WealthCompassDB } from '@/db/schema';
import { pushQueue, pull, fullInitialPush, type RemoteStore, type RemoteRow } from '../engine';
import type { Account } from '@/db/types';

function memoryStore(opts: { failUpsert?: boolean } = {}): RemoteStore & { tables: Map<string, Map<string, RemoteRow>> } {
  const tables = new Map<string, Map<string, RemoteRow>>();
  const t = (name: string) => { if (!tables.has(name)) tables.set(name, new Map()); return tables.get(name)!; };
  return {
    tables,
    async upsertRows(table, rows) { if (opts.failUpsert) throw new Error('network down'); for (const r of rows) t(table).set(r.id, r); },
    async fetchSince(table, cursor) { return [...t(table).values()].filter((r) => !cursor || r.updated_at > cursor).sort((a, b) => a.updated_at.localeCompare(b.updated_at)); },
    async deleteAll(table) { t(table).clear(); },
    async userId() { return 'user-1'; },
  };
}
const account = (id: string, updatedAt: string, name = 'Main'): Account => ({ id, name, type: 'bank', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 0, createdAt: updatedAt, updatedAt, syncStatus: 'local' });

describe('sync engine', () => {
  let db: WealthCompassDB;
  beforeEach(async () => { db = createTestDb(); await db.syncMeta.put({ key: 'cloudEnabled', value: '1' }); });

  it('push uploads queued records, marks them synced and clears the queue', async () => {
    const store = memoryStore();
    const a = account('a1', '2026-10-01T10:00:00.000Z');
    await db.accounts.put(a);
    await db.syncQueue.add({ table: 'accounts', recordId: a.id, op: 'upsert', payload: a, queuedAt: a.updatedAt, attempts: 0 });
    const n = await pushQueue(store, db);
    expect(n).toBe(1);
    expect(await db.syncQueue.count()).toBe(0);
    expect((await db.accounts.get('a1'))!.syncStatus).toBe('synced');
    expect(store.tables.get('accounts')!.get('a1')!.deleted_at).toBeNull();
  });

  it('push failure increments attempts and keeps the queue', async () => {
    const store = memoryStore({ failUpsert: true });
    const a = account('a1', '2026-10-01T10:00:00.000Z');
    await db.syncQueue.add({ table: 'accounts', recordId: a.id, op: 'upsert', payload: a, queuedAt: a.updatedAt, attempts: 0 });
    await expect(pushQueue(store, db)).rejects.toThrow('network down');
    const items = await db.syncQueue.toArray();
    expect(items).toHaveLength(1);
    expect(items[0]!.attempts).toBe(1);
    expect(items[0]!.lastError).toBe('network down');
    expect((await db.syncMeta.get('lastSyncError'))!.value).toBe('network down');
  });

  it('delete ops upload tombstones', async () => {
    const store = memoryStore();
    await db.syncQueue.add({ table: 'accounts', recordId: 'a1', op: 'delete', payload: { id: 'a1', deletedAt: '2026-10-02T00:00:00.000Z' }, queuedAt: '2026-10-02T00:00:00.000Z', attempts: 0 });
    await pushQueue(store, db);
    expect(store.tables.get('accounts')!.get('a1')!.deleted_at).toBe('2026-10-02T00:00:00.000Z');
  });

  it('pull inserts remote records and advances the cursor', async () => {
    const store = memoryStore();
    const a = account('r1', '2026-10-03T00:00:00.000Z', 'Remote');
    store.tables.set('accounts', new Map([[a.id, { id: a.id, data: a, updated_at: a.updatedAt, deleted_at: null }]]));
    const r = await pull(store, db);
    expect(r.applied).toBe(1);
    const local = await db.accounts.get('r1');
    expect(local?.name).toBe('Remote');
    expect(local?.syncStatus).toBe('synced');
    expect((await db.syncMeta.get('cursor:accounts'))!.value).toBe(a.updatedAt);
    // second pull brings nothing new
    expect((await pull(store, db)).applied).toBe(0);
  });

  it('pull keeps a newer local version with pending changes and records a conflict', async () => {
    const store = memoryStore();
    const local = account('c1', '2026-10-05T00:00:00.000Z', 'Local newer');
    await db.accounts.put(local);
    await db.syncQueue.add({ table: 'accounts', recordId: 'c1', op: 'upsert', payload: local, queuedAt: local.updatedAt, attempts: 0 });
    const remote = account('c1', '2026-10-04T00:00:00.000Z', 'Remote older');
    store.tables.set('accounts', new Map([['c1', { id: 'c1', data: remote, updated_at: remote.updatedAt, deleted_at: null }]]));
    const r = await pull(store, db);
    expect(r.conflicts).toBe(1);
    expect((await db.accounts.get('c1'))!.name).toBe('Local newer');
    const conflicts = JSON.parse((await db.syncMeta.get('conflicts'))!.value) as { id: string }[];
    expect(conflicts[0]!.id).toBe('c1');
  });

  it('pull applies a newer remote version over an older local one', async () => {
    const store = memoryStore();
    await db.accounts.put(account('u1', '2026-10-01T00:00:00.000Z', 'Old'));
    const remote = account('u1', '2026-10-06T00:00:00.000Z', 'New');
    store.tables.set('accounts', new Map([['u1', { id: 'u1', data: remote, updated_at: remote.updatedAt, deleted_at: null }]]));
    await pull(store, db);
    expect((await db.accounts.get('u1'))!.name).toBe('New');
  });

  it('remote tombstones delete the local record unless local is newer', async () => {
    const store = memoryStore();
    await db.accounts.put(account('d1', '2026-10-01T00:00:00.000Z'));
    await db.accounts.put(account('d2', '2026-10-09T00:00:00.000Z'));
    store.tables.set('accounts', new Map([
      ['d1', { id: 'd1', data: { id: 'd1', deletedAt: '2026-10-07T00:00:00.000Z' }, updated_at: '2026-10-07T00:00:00.000Z', deleted_at: '2026-10-07T00:00:00.000Z' }],
      ['d2', { id: 'd2', data: { id: 'd2', deletedAt: '2026-10-07T00:00:00.000Z' }, updated_at: '2026-10-07T00:00:00.000Z', deleted_at: '2026-10-07T00:00:00.000Z' }],
    ]));
    await pull(store, db);
    expect(await db.accounts.get('d1')).toBeUndefined();
    expect(await db.accounts.get('d2')).toBeDefined();
  });

  it('fullInitialPush enqueues every local record and the profile maps to the user id', async () => {
    const store = memoryStore();
    await db.accounts.put(account('a1', '2026-10-01T00:00:00.000Z'));
    await db.profile.put({ id: 'me', name: 'Amina', locale: 'en', currency: 'AED', profileType: 'salaried', priorities: [], onboardingComplete: true, createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z', notifications: { bills: true, budget: true, savings: true, debt: true, review: true, goals: true } });
    expect(await fullInitialPush(db)).toBe(2);
    await pushQueue(store, db);
    expect(store.tables.get('profiles')!.has('user-1')).toBe(true);
    expect(await db.syncQueue.count()).toBe(0);
  });
});
