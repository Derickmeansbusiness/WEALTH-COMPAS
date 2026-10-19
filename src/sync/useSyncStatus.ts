import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/schema';

export function useSyncStatus() {
  const pending = useLiveQuery(() => db.syncQueue.count(), [], 0);
  const cloud = useLiveQuery(() => db.syncMeta.get('cloudEnabled'), []);
  const lastSync = useLiveQuery(() => db.syncMeta.get('lastSyncAt'), []);
  const lastError = useLiveQuery(() => db.syncMeta.get('lastSyncError'), []);
  return { pending, cloudEnabled: cloud?.value === '1', lastSyncAt: lastSync?.value ?? null, lastError: lastError?.value ?? null };
}
