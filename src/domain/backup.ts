import type { WealthCompassDB } from '@/db/schema';

/**
 * Documented machine-readable backup format.
 * {
 *   "format": "wealth-compass-backup", "version": 1, "exportedAt": ISO datetime,
 *   "tables": { <tableName>: Record[] }   // every user table except attachments blobs (stored as base64 separately)
 * }
 */
export const BACKUP_FORMAT = 'wealth-compass-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_TABLES = [
  'profile', 'accounts', 'categories', 'transactions', 'budgets', 'goals', 'goalContributions', 'investments', 'investmentValuations',
  'assets', 'liabilities', 'projects', 'recurringRules', 'reminders', 'currencyRates', 'learningProgress', 'challengeProgress',
  'snapshots', 'scenarios', 'importBatches',
] as const;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  app: string;
  tables: Record<string, unknown[]>;
  attachments?: { id: string; name: string; mime: string; size: number; createdAt: string; data: string }[];
}

export async function createBackup(db: WealthCompassDB, includeAttachments = true): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) tables[name] = await db.table(name).toArray();
  const out: BackupFile = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), app: 'Wealth Compass 1.0.0', tables };
  if (includeAttachments) {
    const atts = await db.attachments.toArray();
    out.attachments = [];
    for (const a of atts) out.attachments.push({ id: a.id, name: a.name, mime: a.mime, size: a.size, createdAt: a.createdAt, data: await blobToBase64(a.blob) });
  }
  return out;
}

export function validateBackup(data: unknown): { ok: true; file: BackupFile } | { ok: false; error: string } {
  if (!data || typeof data !== 'object') return { ok: false, error: 'Not a JSON object.' };
  const f = data as Partial<BackupFile>;
  if (f.format !== BACKUP_FORMAT) return { ok: false, error: 'This file is not a Wealth Compass backup.' };
  if (typeof f.version !== 'number' || f.version > BACKUP_VERSION) return { ok: false, error: `Unsupported backup version ${String(f.version)}.` };
  if (!f.tables || typeof f.tables !== 'object') return { ok: false, error: 'Backup has no tables.' };
  return { ok: true, file: f as BackupFile };
}

/** Restore replaces all current data in the target database (caller confirms with the user first). */
export async function restoreBackup(db: WealthCompassDB, file: BackupFile): Promise<{ restored: number }> {
  let restored = 0;
  await db.transaction('rw', db.tables, async () => {
    for (const name of BACKUP_TABLES) {
      const rows = file.tables[name];
      if (!Array.isArray(rows)) continue;
      await db.table(name).clear();
      if (rows.length) await db.table(name).bulkPut(rows);
      restored += rows.length;
    }
    await db.attachments.clear();
    if (file.attachments) {
      for (const a of file.attachments) {
        await db.attachments.put({ id: a.id, name: a.name, mime: a.mime, size: a.size, createdAt: a.createdAt, blob: base64ToBlob(a.data, a.mime) });
        restored++;
      }
    }
  });
  return { restored };
}

export async function wipeDatabase(db: WealthCompassDB): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
