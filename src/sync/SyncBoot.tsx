import { useEffect } from 'react';
import { initSync, stopAutoSync } from './engine';
/** Mount once inside App to start background synchronisation when cloud sync is configured. Renders nothing. */
export function SyncBoot() {
  useEffect(() => { initSync(); return () => stopAutoSync(); }, []);
  return null;
}
