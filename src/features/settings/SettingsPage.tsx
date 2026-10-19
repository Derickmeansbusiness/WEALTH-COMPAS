import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { User, Tags, Bell, Cloud, Database, Sparkles, Info, Download, Upload, Trash2, ShieldCheck, WifiOff, CloudOff, CheckCircle2, AlertTriangle, LogOut, Plus } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, Input, Select, Switch, MoneyInput, Tabs, ConfirmDialog, Dialog, InlineAlert, Badge, Icon, Skeleton, EmptyState, Checkbox } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { updateProfile, upsert, remove, createCategory } from '@/db/repo';
import { db, getDataMode, setDataMode } from '@/db/schema';
import { createBackup, validateBackup, restoreBackup, wipeDatabase, BACKUP_FORMAT, BACKUP_VERSION, BACKUP_TABLES } from '@/domain/backup';
import { toCSV, downloadText } from '@/lib/csv';
import { CURRENCIES, currencyName, formatMoney, toMajor } from '@/lib/money';
import { formatDate, today } from '@/lib/dates';
import { useUI } from '@/store/ui';
import { useT } from '@/i18n';
import { toast } from '@/store/toast';
import { appConfig } from '@/config/app.config';
import { CloudAccountPanel } from '@/sync/CloudAccountPanel';
import { useSyncStatus } from '@/sync/useSyncStatus';
import { useOnline } from '@/app/useOnline';
import { enterDemo } from '@/demo/seed';
import type { Category, Priority, ProfileType, Locale } from '@/db/types';
import { cn } from '@/lib/cn';

type Tab = 'profile' | 'categories' | 'reminders' | 'cloud' | 'data' | 'about';
const PROFILES: ProfileType[] = ['salaried', 'variable', 'freelancer', 'business', 'student', 'investor', 'other'];
const PRIORITIES: Priority[] = ['control_spending', 'save_regularly', 'pay_debt', 'emergency_fund', 'start_investing', 'buy_property', 'start_business', 'fund_education', 'retirement', 'support_family', 'other'];
const COLORS = ['#087f63', '#0b493c', '#d9bc76', '#101d30', '#64748b', '#1e3a8a', '#0e7490', '#4338ca', '#be123c', '#7c3aed', '#b45309', '#c2410c', '#db2777', '#9333ea', '#0891b2', '#15803d', '#991b1b'];

export default function SettingsPage() {
  const f = useFinance();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'profile';
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });
  if (f.loading || !f.profile) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-48" /><Skeleton className="h-10" /><Skeleton className="h-96" /></div>;
  return (
    <div className="space-y-5">
      <PageHeader title="Settings & Profile" subtitle="Your preferences, categories, reminders, backups and privacy controls." />
      <SyncStatusPanel />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'profile', label: 'Profile' }, { value: 'categories', label: 'Categories' }, { value: 'reminders', label: 'Reminders' }, { value: 'cloud', label: 'Cloud account' }, { value: 'data', label: 'Data & privacy' }, { value: 'about', label: 'About' }]} />
      {tab === 'profile' && <ProfileTab f={f} />}
      {tab === 'categories' && <CategoriesTab f={f} />}
      {tab === 'reminders' && <RemindersTab f={f} />}
      {tab === 'cloud' && <CloudTab />}
      {tab === 'data' && <DataTab f={f} />}
      {tab === 'about' && <AboutTab />}
    </div>
  );
}

function SyncStatusPanel() {
  const online = useOnline();
  const s = useSyncStatus();
  const { t } = useT();
  let icon = <CheckCircle2 className="h-5 w-5 text-emerald" />, title = t('common.savedOnDevice'), body = 'Every record is stored in this browser\'s IndexedDB. Cloud sync is off.';
  if (!online) { icon = <WifiOff className="h-5 w-5 text-amber" />; title = 'Offline'; body = t('common.offline'); }
  else if (s.cloudEnabled && s.lastError) { icon = <AlertTriangle className="h-5 w-5 text-rose" />; title = 'Last synchronisation failed'; body = s.lastError; }
  else if (s.cloudEnabled && s.pending > 0) { icon = <CloudOff className="h-5 w-5 text-amber" />; title = `${t('common.syncPending')} (${s.pending})`; body = 'Changes are safe on this device and will upload when the connection allows.'; }
  else if (s.cloudEnabled) { icon = <Cloud className="h-5 w-5 text-emerald" />; title = t('common.synced'); body = s.lastSyncAt ? `Last synchronised ${new Date(s.lastSyncAt).toLocaleString()}.` : 'No synchronisation has completed yet.'; }
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-elev px-4 py-3" role="status">
      {icon}<div><p className="text-sm font-semibold">{title}</p><p className="text-xs text-fg-muted">{body}</p></div>
    </div>
  );
}

function ProfileTab({ f }: { f: ReturnType<typeof useFinance> }) {
  const p = f.profile!;
  const { t } = useT();
  const { theme, setTheme, setLocale, privacyMode, togglePrivacy } = useUI();
  const [name, setName] = useState(p.name);
  const [profileType, setProfileType] = useState(p.profileType);
  const [priorities, setPriorities] = useState<Priority[]>(p.priorities);
  const [income, setIncome] = useState<number | null>(p.monthlyIncomeMinor ?? null);
  const [currency, setCurrency] = useState(p.currency);
  const [locale, setLoc] = useState<Locale>(p.locale);
  const [emergencyMonths, setEmergencyMonths] = useState(p.emergencyMonths ?? 3);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setName(p.name); setProfileType(p.profileType); setPriorities(p.priorities); setIncome(p.monthlyIncomeMinor ?? null); setCurrency(p.currency); setLoc(p.locale); setEmergencyMonths(p.emergencyMonths ?? 3); }, [p]);
  const save = async () => {
    setBusy(true);
    await updateProfile({ name: name.trim(), profileType, priorities, monthlyIncomeMinor: income, currency, locale, emergencyMonths });
    setLocale(locale);
    setBusy(false);
    toast.success('Profile saved');
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="About you" icon={<User className="h-4.5 w-4.5" />} subtitle="Stored only on this device" />
        <div className="space-y-4">
          <Input label="Name" hint="optional" value={name} onChange={(e) => setName(e.target.value)} placeholder="Used for your greeting" />
          <Select label="Financial profile" value={profileType} onChange={(e) => setProfileType(e.target.value as ProfileType)}>{PROFILES.map((x) => <option key={x} value={x}>{t(`profile.${x}`)}</option>)}</Select>
          <div>
            <p className="mb-1.5 text-sm font-medium">Priorities</p>
            <div className="flex flex-wrap gap-1.5">{PRIORITIES.map((x) => <button key={x} type="button" aria-pressed={priorities.includes(x)} onClick={() => setPriorities(priorities.includes(x) ? priorities.filter((y) => y !== x) : [...priorities, x])} className={cn('h-9 rounded-full border px-3 text-xs font-medium transition-colors', priorities.includes(x) ? 'border-emerald bg-emerald-50 text-emerald dark:bg-emerald/20' : 'border-border text-fg-muted hover:text-fg')}>{t(`prio.${x}`)}</button>)}</div>
          </div>
          <MoneyInput label="Monthly income" hint="optional" currency={currency} value={income} onChange={setIncome} help="Used to prefill budgets and the health score when records are thin." />
          <Input label="Emergency fund target (months of essential costs)" type="number" min={1} max={12} value={emergencyMonths} onChange={(e) => setEmergencyMonths(Math.max(1, Math.min(12, Number(e.target.value) || 3)))} />
          <Button loading={busy} onClick={save}>Save profile</Button>
        </div>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader title="Money & language" />
          <div className="space-y-4">
            <Select label="Reporting currency" value={currency} onChange={(e) => setCurrency(e.target.value)} help="Totals and net worth are shown in this currency.">{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {currencyName(c.code)}</option>)}</Select>
            {currency !== p.currency && <InlineAlert tone="warning" title="Past records are not converted">Changing the reporting currency does not rewrite existing transactions. Amounts in {p.currency} will appear as "unconverted" until you add a manual exchange rate under Assets & Liabilities.</InlineAlert>}
            <Select label="Language" value={locale} onChange={(e) => setLoc(e.target.value as Locale)}><option value="en">English</option><option value="fr">Français</option></Select>
            <Button variant="outline" loading={busy} onClick={save}>Apply</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title="Appearance" />
          <Select label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}><option value="system">Follow device</option><option value="light">Light</option><option value="dark">Dark</option></Select>
          <Switch checked={privacyMode} onChange={togglePrivacy} label="Privacy mode" description="Hide amounts on screen (useful in public)" />
        </Card>
      </div>
    </div>
  );
}

function CategoriesTab({ f }: { f: ReturnType<typeof useFinance> }) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState<'expense' | 'income' | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const list = (kind: 'expense' | 'income') => f.categories.filter((c) => c.kind === kind && (showArchived || !c.archived)).sort((a, b) => a.sortOrder - b.sortOrder);
  const toggle = async (c: Category, patch: Partial<Category>) => { await upsert('categories', { ...c, ...patch }); };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><p className="text-sm text-fg-muted">Essential categories feed the emergency-fund target and the health score.</p><Checkbox checked={showArchived} onChange={setShowArchived} label="Show archived" /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(['expense', 'income'] as const).map((kind) => (
          <Card key={kind}>
            <CardHeader title={kind === 'expense' ? 'Expense categories' : 'Income categories'} icon={<Tags className="h-4.5 w-4.5" />} action={<Button size="sm" variant="outline" onClick={() => setCreating(kind)}><Plus className="h-4 w-4" />Add</Button>} />
            <ul className="divide-y divide-border">
              {list(kind).map((c) => (
                <li key={c.id} className={cn('flex items-center gap-3 py-2', c.archived && 'opacity-50')}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${c.color}1a`, color: c.color }}><Icon name={c.icon} className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.name}</span><span className="text-xs text-fg-muted">{c.custom ? 'Custom' : 'Default'}{c.essential ? ' · essential' : ''}{c.archived ? ' · archived' : ''}</span></span>
                  {kind === 'expense' && <button type="button" onClick={() => toggle(c, { essential: !c.essential })} className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', c.essential ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald/20 dark:text-emerald-100' : 'bg-muted text-fg-muted')} aria-pressed={c.essential}>Essential</button>}
                  <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>Edit</Button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <CategoryDialog open={!!editing || !!creating} category={editing} kind={creating ?? editing?.kind ?? 'expense'} onClose={() => { setEditing(null); setCreating(null); }} />
    </div>
  );
}

function CategoryDialog({ open, category, kind, onClose }: { open: boolean; category: Category | null; kind: 'expense' | 'income'; onClose: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]!);
  const [essential, setEssential] = useState(false);
  useEffect(() => { setName(category?.name ?? ''); setColor(category?.color ?? COLORS[0]!); setEssential(category?.essential ?? false); }, [category, open]);
  const save = async () => {
    if (!name.trim()) return;
    if (category) await upsert('categories', { ...category, name: name.trim(), color, essential });
    else await createCategory({ name: name.trim(), kind, icon: 'Star', color, essential });
    toast.success(category ? 'Category updated' : 'Category created');
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title={category ? 'Edit category' : `New ${kind} category`} size="sm" sheetOnMobile={false} footer={<>{category && <Button variant="outline" onClick={async () => { await upsert('categories', { ...category, archived: !category.archived }); onClose(); }}>{category.archived ? 'Unarchive' : 'Archive'}</Button>}<Button onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <div><p className="mb-1.5 text-sm font-medium">Colour</p><div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} className={cn('h-8 w-8 rounded-full border-2', color === c ? 'border-fg' : 'border-transparent')} style={{ background: c }} />)}</div></div>
        {kind === 'expense' && <Switch checked={essential} onChange={setEssential} label="Essential living cost" description="Counts toward your emergency fund target" />}
        {category && !category.custom && <p className="text-xs text-fg-muted">Default categories can be renamed or archived but not deleted, so old records keep their meaning.</p>}
      </div>
    </Dialog>
  );
}

function RemindersTab({ f }: { f: ReturnType<typeof useFinance> }) {
  const p = f.profile!;
  const n = p.notifications;
  const set = (key: keyof typeof n, v: boolean) => updateProfile({ notifications: { ...n, [key]: v } });
  const upcoming = [...f.reminders].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const labels: Record<keyof typeof n, [string, string]> = { bills: ['Upcoming bills', 'Recurring expenses that are due soon'], budget: ['Budget thresholds', 'When a category passes its alert level'], savings: ['Savings contributions', 'Reminders to fund your goals'], debt: ['Debt payments', 'Before a repayment is due'], review: ['Financial review', 'A monthly nudge to look at your numbers'], goals: ['Goal achievements', 'Milestones and completed goals'] };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Notification types" icon={<Bell className="h-4.5 w-4.5" />} />
        {(Object.keys(labels) as (keyof typeof n)[]).map((k) => <Switch key={k} checked={n[k]} onChange={(v) => set(k, v)} label={labels[k][0]} description={labels[k][1]} />)}
        <InlineAlert tone="info" title="In-app reminders only">Reminders appear inside Wealth Compass (dashboard and this list). Browser push notifications are not enabled because no push infrastructure is configured for this edition, so the app makes no promise it cannot keep.</InlineAlert>
      </Card>
      <Card>
        <CardHeader title="Your reminders" subtitle={`${upcoming.filter((r) => !r.done).length} open`} />
        {upcoming.length === 0 ? <EmptyState title="No reminders" body="Goals and debts offer a reminder toggle; budgets alert automatically." /> : (
          <ul className="divide-y divide-border">
            {upcoming.map((r) => (
              <li key={r.id} className={cn('flex items-center gap-3 py-2', r.done && 'opacity-50')}>
                <Badge tone={r.done ? 'neutral' : r.dueDate < today() ? 'danger' : 'info'}>{r.type}</Badge>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.title}</span><span className="text-xs text-fg-muted">{formatDate(r.dueDate, f.locale)}{r.amountMinor != null ? ` · ${formatMoney(r.amountMinor, r.currency ?? f.currency)}` : ''}{r.done ? ' · done' : ''}</span></span>
                {!r.done && <Button size="sm" variant="outline" onClick={() => upsert('reminders', { ...r, done: true })}>Done</Button>}
                <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Delete reminder" onClick={() => remove('reminders', r.id)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CloudTab() {
  const { t } = useT();
  return (
    <div className="space-y-4">
      <InlineAlert tone="warning" title="Guest mode storage">{t('onb.guestNotice')}</InlineAlert>
      <Card><CardHeader title="Cloud account & multi-device sync" icon={<Cloud className="h-4.5 w-4.5" />} subtitle="Optional. Your records are encrypted in transit and protected by row-level security so only you can read them." /><CloudAccountPanel /></Card>
    </div>
  );
}

function DataTab({ f }: { f: ReturnType<typeof useFinance> }) {
  const navigate = useNavigate();
  const [restoreFile, setRestoreFile] = useState<{ name: string; file: ReturnType<typeof validateBackup> } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const demo = getDataMode() === 'demo';
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setEstimate({ usage: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {});
  }, []);
  const exportBackup = async () => {
    setBusy('backup');
    try { const b = await createBackup(db, true); downloadText(JSON.stringify(b, null, 2), `wealth-compass-backup-${today()}.json`, 'application/json'); toast.success('Backup exported', 'Keep the file somewhere safe; it contains all your records.'); }
    catch (e) { toast.error('Backup failed', e instanceof Error ? e.message : undefined); } finally { setBusy(null); }
  };
  const exportTx = () => {
    const cat = new Map(f.categories.map((c) => [c.id, c.name]));
    const acc = new Map(f.accounts.map((a) => [a.id, a.name]));
    const rows: (string | number)[][] = [['id', 'date', 'type', 'status', 'amount', 'currency', 'account', 'to_account', 'to_amount', 'category', 'merchant', 'description', 'tags', 'project_id', 'principal', 'interest', 'fee', 'investment_id', 'quantity', 'remittance_destination_currency', 'remittance_destination_amount', 'remittance_fee', 'remittance_recipient']];
    for (const t of [...f.transactions].sort((a, b) => a.date.localeCompare(b.date))) rows.push([t.id, t.date, t.type, t.status, toMajor(t.amountMinor, t.currency).toString(), t.currency, acc.get(t.accountId ?? '') ?? '', acc.get(t.toAccountId ?? '') ?? '', t.toAmountMinor != null ? toMajor(t.toAmountMinor, f.accounts.find((a) => a.id === t.toAccountId)?.currency ?? t.currency).toString() : '', cat.get(t.categoryId ?? '') ?? '', t.merchant ?? '', t.description ?? '', t.tags.join(';'), t.projectId ?? '', t.principalMinor != null ? toMajor(t.principalMinor, t.currency) : '', t.interestMinor != null ? toMajor(t.interestMinor, t.currency) : '', t.feeMinor != null ? toMajor(t.feeMinor, t.currency) : '', t.investmentId ?? '', t.quantity ?? '', t.remittance?.destinationCurrency ?? '', t.remittance ? toMajor(t.remittance.destinationAmountMinor, t.remittance.destinationCurrency) : '', t.remittance ? toMajor(t.remittance.feeMinor, t.currency) : '', t.remittance?.recipient ?? '']);
    downloadText(toCSV(rows), `wealth-compass-transactions-${today()}.csv`, 'text/csv;charset=utf-8');
    toast.success('Transactions exported', `${f.transactions.length} records`);
  };
  const pickRestore = async (file: File) => {
    try { const data = JSON.parse(await file.text()); const v = validateBackup(data); setRestoreFile({ name: file.name, file: v }); if (v.ok) setConfirmRestore(true); }
    catch { setRestoreFile({ name: file.name, file: { ok: false, error: 'The file is not valid JSON.' } }); }
  };
  const doRestore = async () => {
    if (!restoreFile || !restoreFile.file.ok) return;
    setBusy('restore');
    try { const { restored } = await restoreBackup(db, restoreFile.file.file); toast.success('Backup restored', `${restored} records loaded. Reloading…`); setTimeout(() => window.location.reload(), 800); }
    catch (e) { toast.error('Restore failed', e instanceof Error ? e.message : undefined); setBusy(null); }
  };
  const doDelete = async () => {
    setBusy('delete');
    await wipeDatabase(db);
    try { Object.keys(localStorage).filter((k) => k.startsWith('wc:')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
    setDataMode('live');
    navigate('/welcome', { replace: true });
    window.location.reload();
  };
  const requestPersist = async () => { const r = await navigator.storage?.persist?.(); setPersisted(r ?? false); toast.info(r ? 'Storage marked persistent' : 'Browser declined', r ? 'The browser will avoid evicting your data under storage pressure.' : 'Some browsers only grant this to installed apps or after regular use.'); };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Backup & export" icon={<Database className="h-4.5 w-4.5" />} subtitle="You own your data. No subscription needed to take it with you." />
          <div className="space-y-3">
            <Button onClick={exportBackup} loading={busy === 'backup'} className="w-full justify-start"><Download className="h-4 w-4" />Export full backup (JSON)</Button>
            <Button variant="outline" onClick={exportTx} className="w-full justify-start"><Download className="h-4 w-4" />Export all transactions (CSV)</Button>
            <p className="text-xs text-fg-muted">The JSON backup includes every table ({BACKUP_TABLES.length}) plus attachments, in the documented <code>{BACKUP_FORMAT}</code> v{BACKUP_VERSION} format. Importing it on another device restores everything.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Restore from backup" icon={<Upload className="h-4.5 w-4.5" />} subtitle="Replaces everything currently on this device" />
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong px-4 py-6 text-sm text-fg-muted hover:bg-muted"><Upload className="h-4 w-4" />Choose a wealth-compass-backup-*.json file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void pickRestore(file); e.target.value = ''; }} /></label>
          {restoreFile && !restoreFile.file.ok && <p role="alert" className="mt-2 text-xs text-rose">{restoreFile.name}: {restoreFile.file.error}</p>}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Device storage" icon={<ShieldCheck className="h-4.5 w-4.5" />} />
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-fg-muted">Records</dt><dd className="tnum">{f.transactions.length} transactions · {f.accounts.length} accounts · {f.goals.length} goals</dd></div>
            {estimate && <div className="flex justify-between"><dt className="text-fg-muted">Storage used</dt><dd className="tnum">{(estimate.usage / 1024 / 1024).toFixed(1)} MB{estimate.quota ? ` of ~${(estimate.quota / 1024 / 1024 / 1024).toFixed(1)} GB available` : ''}</dd></div>}
            <div className="flex justify-between"><dt className="text-fg-muted">Persistent storage</dt><dd>{persisted == null ? 'Unknown' : persisted ? 'Granted' : 'Not granted'}</dd></div>
          </dl>
          {!persisted && <Button variant="outline" size="sm" className="mt-3" onClick={requestPersist}>Request persistent storage</Button>}
          <p className="mt-3 text-xs text-fg-muted">Browser storage is not encrypted at rest by the app. Anyone with access to this unlocked device and browser profile could read the data. Use your device lock, and export a backup before clearing browser data or changing phones.</p>
        </Card>
        <Card>
          <CardHeader title="Demo mode" icon={<Sparkles className="h-4.5 w-4.5" />} subtitle="Sample data lives in a separate database and never mixes with your records" />
          {demo ? <Button variant="outline" onClick={() => { setDataMode('live'); window.location.href = '/'; }}><LogOut className="h-4 w-4" />Exit demo and return to my data</Button> : <Button variant="outline" onClick={() => enterDemo()}><Sparkles className="h-4 w-4" />Open the conference demo</Button>}
        </Card>
      </div>
      <Card className="border-rose/30">
        <CardHeader title="Delete all data on this device" icon={<Trash2 className="h-4.5 w-4.5 text-rose" />} subtitle={demo ? 'Clears the demo database only.' : 'Removes every record from this browser. Export a backup first if you might want it back.'} />
        <Button variant="danger" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" />Delete everything…</Button>
      </Card>
      <ConfirmDialog open={confirmRestore} onClose={() => setConfirmRestore(false)} onConfirm={doRestore} title="Replace current data?" confirmLabel="Restore backup" body={<span>Restoring <strong>{restoreFile?.name}</strong> will delete everything currently stored on this device and load the backup instead. This cannot be undone.</span>} />
      <Dialog open={deleteOpen} onClose={() => { setDeleteOpen(false); setDeleteText(''); }} title="Delete all data" size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" disabled={deleteText !== 'DELETE'} loading={busy === 'delete'} onClick={doDelete}>Delete permanently</Button></>}>
        <p className="text-sm text-fg-muted">Type <strong>DELETE</strong> to confirm. All accounts, transactions, goals, investments, debts, projects and settings on this device will be erased.</p>
        <Input className="mt-3" label="Confirmation" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoFocus />
      </Dialog>
    </div>
  );
}

function AboutTab() {
  const c = appConfig.conference;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title={`${appConfig.app.name} ${appConfig.app.version}`} icon={<Info className="h-4.5 w-4.5" />} subtitle={appConfig.app.tagline} />
        <dl className="space-y-2 text-sm">
          <div><dt className="text-xs uppercase tracking-wide text-fg-muted">Edition</dt><dd>{appConfig.app.edition}</dd></div>
          {c.enabled && <div><dt className="text-xs uppercase tracking-wide text-fg-muted">Conference</dt><dd>{c.name} · {c.city}, {c.country} · {formatDate(c.date)}</dd></div>}
          <div><dt className="text-xs uppercase tracking-wide text-fg-muted">Presented by</dt><dd>{c.presenter.name}, {c.presenter.title}</dd></div>
          {c.links.length > 0 && <div><dt className="text-xs uppercase tracking-wide text-fg-muted">Links</dt><dd className="flex flex-wrap gap-3">{c.links.map((l) => <a key={l.url} className="text-emerald underline" href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}</dd></div>}
        </dl>
        <p className="mt-4 text-xs text-fg-muted">{c.presenter.note}</p>
        <p className="mt-2 text-xs text-fg-muted">{appConfig.legal.disclaimer}</p>
      </Card>
      <Card>
        <CardHeader title="Privacy, in plain words" icon={<ShieldCheck className="h-4.5 w-4.5" />} />
        <ul className="space-y-2 text-sm">
          {['Your records stay on this device unless you create a cloud account and turn on sync.', 'There is no bank linking and we never ask for banking passwords.', 'No administrator, presenter or conference organiser can see your numbers. There is no admin view of attendee data.', 'You can export everything as JSON or CSV and delete everything at any time.', 'The assistant is rules-based and runs on your device; nothing is sent to an AI service.', 'If you enable cloud sync, rows are protected by database row-level security so only your account can read them.'].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />{t}</li>)}
        </ul>
        <p className="mt-4 text-xs text-fg-muted">Backup format: a JSON object with <code>format: "{BACKUP_FORMAT}"</code>, <code>version: {BACKUP_VERSION}</code>, <code>exportedAt</code>, and <code>tables</code> keyed by table name ({BACKUP_TABLES.join(', ')}), plus base64 <code>attachments</code>. Documented in docs/DATA_FORMAT.md.</p>
      </Card>
    </div>
  );
}
