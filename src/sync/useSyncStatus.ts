import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/schema';
import type { ConflictEntry } from './engine';

export function useSyncStatus() {
  const pending = useLiveQuery(() => db.syncQueue.count(), [], 0);
  const cloud = useLiveQuery(() => db.syncMeta.get('cloudEnabled'), []);
  const lastSync = useLiveQuery(() => db.syncMeta.get('lastSyncAt'), []);
  const lastError = useLiveQuery(() => db.syncMeta.get('lastSyncError'), []);
  const conflictsRaw = useLiveQuery(() => db.syncMeta.get('conflicts'), []);
  let conflicts: ConflictEntry[] = [];
  try { conflicts = JSON.parse(conflictsRaw?.value ?? '[]') as ConflictEntry[]; } catch { conflicts = []; }
  return { pending, cloudEnabled: cloud?.value === '1', lastSyncAt: lastSync?.value || null, lastError: lastError?.value || null, conflicts };
}
