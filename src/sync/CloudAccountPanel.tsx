import { useState } from 'react';
import { Cloud, CloudOff, RefreshCw, LogOut, ShieldCheck, Trash2, AlertTriangle } from 'lucide-react';
import { Button, Input, InlineAlert, Switch, ConfirmDialog, Dialog, Badge } from '@/components/ui';
import { isCloudConfigured, signInWithEmail, signUpWithEmail, signInWithOtp, signOut, useAuth } from './supabase';
import { syncNow, enableCloud, disableCloud, clearConflicts, deleteCloudData } from './engine';
import { useSyncStatus } from './useSyncStatus';
import { useOnline } from '@/app/useOnline';
import { toast } from '@/store/toast';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/cn';

/** Compact status line: "Saved on this device" / "Cloud synchronisation pending (n)" / "Successfully synchronised …". */
export function SyncStatusLine({ className }: { className?: string }) {
  const s = useSyncStatus();
  const online = useOnline();
  let text = 'Saved on this device';
  let Icon = ShieldCheck;
  let tone = 'text-fg-muted';
  if (s.cloudEnabled) {
    if (s.lastError) { text = `Sync problem: ${s.lastError}`; Icon = AlertTriangle; tone = 'text-rose'; }
    else if (!online) { text = `Offline — ${s.pending} change${s.pending === 1 ? '' : 's'} waiting to sync`; Icon = CloudOff; }
    else if (s.pending > 0) { text = `Cloud synchronisation pending (${s.pending})`; Icon = CloudOff; }
    else if (s.lastSyncAt) { text = `Successfully synchronised ${formatDate(s.lastSyncAt, 'en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`; Icon = Cloud; tone = 'text-emerald'; }
    else { text = 'Cloud sync enabled — waiting for first sync'; Icon = Cloud; }
  }
  return <p className={cn('flex items-center gap-1.5 text-xs', tone, className)} role="status"><Icon className="h-3.5 w-3.5" aria-hidden="true" />{text}</p>;
}

export function CloudAccountPanel() {
  if (!isCloudConfigured()) {
    return (
      <div className="space-y-3">
        <InlineAlert tone="info" title="Cloud sync is not configured for this deployment">
          Your records stay on this device only. To keep them safe, export a backup from Data &amp; privacy and store it somewhere you trust (for example your own cloud drive).
        </InlineAlert>
        <p className="text-xs text-fg-muted">Deployers can enable optional accounts by setting <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>. See supabase/README.md.</p>
      </div>
    );
  }
  return <ConfiguredPanel />;
}

function ConfiguredPanel() {
  const { user, loading } = useAuth();
  if (loading) return <p className="text-sm text-fg-muted">Checking account…</p>;
  return user ? <SignedIn email={user.email ?? ''} /> : <SignedOut />;
}

function SignedOut() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submit = async () => {
    setError(''); setNotice('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter a valid email address.'); return; }
    if (mode !== 'magic' && password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setBusy(true);
    try {
      if (mode === 'signin') { await signInWithEmail(email, password); toast.success('Signed in'); }
      else if (mode === 'signup') { const r = await signUpWithEmail(email, password); if (r.needsConfirmation) setNotice('Account created. Check your inbox and confirm your email, then sign in.'); else toast.success('Account created'); }
      else { await signInWithOtp(email); setNotice('Magic link sent. Open it on this device to sign in.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <InlineAlert tone="info" title="Optional account for backup and multi-device sync">
        Your financial records (accounts, transactions, budgets, goals, investments, debts, projects) are copied to your private cloud space, protected by row-level security so only you can read them. Receipt attachments stay on the device in this version. No bank connection, no payment.
      </InlineAlert>
      <div className="flex gap-1 rounded-xl bg-muted p-1" role="tablist">
        {(['signin', 'signup', 'magic'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => setMode(m)} className={cn('flex-1 rounded-lg px-3 py-1.5 text-sm font-medium', mode === m ? 'bg-elev shadow-sm' : 'text-fg-muted')}>{m === 'signin' ? 'Sign in' : m === 'signup' ? 'Create account' : 'Magic link'}</button>)}
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'magic' && <Input label="Password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} help={mode === 'signup' ? 'At least 8 characters.' : undefined} />}
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {notice && <InlineAlert tone="success">{notice}</InlineAlert>}
        <Button type="submit" loading={busy}>{mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send magic link'}</Button>
      </form>
    </div>
  );
}

function SignedIn({ email }: { email: string }) {
  const s = useSyncStatus();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [typed, setTyped] = useState('');
  const runSync = async () => {
    setBusy(true);
    const r = await syncNow();
    setBusy(false);
    if (r.skipped === 'offline') toast.info('You are offline', 'Changes will sync when you are back online.');
    else if (r.skipped === 'disabled') toast.info('Auto-sync is off', 'Turn it on to synchronise.');
    else if (!r.ok) toast.error('Sync failed', r.error);
    else toast.success('Synchronised', `${r.pushed} uploaded · ${r.pulled} downloaded${r.conflicts ? ` · ${r.conflicts} conflicts kept local` : ''}`);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border p-3">
        <div><p className="text-sm font-medium">{email}</p><SyncStatusLine className="mt-0.5" /></div>
        <Badge tone={s.cloudEnabled ? 'success' : 'neutral'}>{s.cloudEnabled ? 'Sync on' : 'Sync off'}</Badge>
      </div>
      <Switch checked={s.cloudEnabled} onChange={async (v) => { if (v) { await enableCloud(); toast.success('Cloud sync enabled', 'Uploading your records…'); } else { await disableCloud(); toast.info('Cloud sync paused'); } }} label="Automatic synchronisation" description="Runs after each change, when you come back online, and every two minutes." />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={runSync} loading={busy} disabled={!online}><RefreshCw className="h-4 w-4" />Sync now{s.pending > 0 ? ` (${s.pending} pending)` : ''}</Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirmOut(true)}><LogOut className="h-4 w-4" />Sign out</Button>
        <Button variant="ghost" size="sm" className="text-rose" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" />Delete my cloud data</Button>
      </div>
      {s.lastError && <InlineAlert tone="warning" title="Last sync error">{s.lastError}</InlineAlert>}
      {s.conflicts.length > 0 && (
        <InlineAlert tone="warning" title={`${s.conflicts.length} conflict${s.conflicts.length === 1 ? '' : 's'} resolved by keeping your newer version`} action={<Button size="sm" variant="outline" onClick={() => clearConflicts()}>Clear list</Button>}>
          <ul className="mt-1 space-y-0.5 text-xs">{s.conflicts.slice(-10).map((c, i) => <li key={i}>{c.table} · {c.id.slice(0, 8)}… local {formatDate(c.localUpdatedAt, 'en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} vs remote {formatDate(c.remoteUpdatedAt, 'en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</li>)}</ul>
        </InlineAlert>
      )}
      <ConfirmDialog open={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out?" confirmLabel="Sign out" danger={false} body="Your data stays on this device and keeps working offline. Automatic sync pauses until you sign in again." onConfirm={async () => { try { await signOut(); toast.success('Signed out'); } catch (e) { toast.error('Could not sign out', e instanceof Error ? e.message : undefined); } }} />
      <Dialog open={confirmDelete} onClose={() => { setConfirmDelete(false); setTyped(''); }} title="Delete my cloud data" size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button><Button variant="danger" disabled={typed !== 'DELETE'} loading={busy} onClick={async () => { setBusy(true); try { await deleteCloudData(); toast.success('Cloud data deleted', 'Your device copy is untouched.'); setConfirmDelete(false); } catch (e) { toast.error('Could not delete', e instanceof Error ? e.message : undefined); } finally { setBusy(false); setTyped(''); } }}>Delete cloud data</Button></>}>
        <p className="text-sm text-fg-muted">This removes every record stored under your account on the server. The copy on this device is kept. Auto-sync is switched off; turning it back on re-uploads your device records.</p>
        <Input className="mt-3" label='Type "DELETE" to confirm' value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </Dialog>
    </div>
  );
}
