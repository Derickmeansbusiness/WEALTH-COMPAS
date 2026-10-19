import { InlineAlert } from '@/components/ui';
/** Placeholder until the sync module lands; Settings renders this component for the cloud-account section. */
export function CloudAccountPanel() {
  return <InlineAlert tone="info" title="Cloud sync not configured">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable optional accounts and multi-device sync.</InlineAlert>;
}
