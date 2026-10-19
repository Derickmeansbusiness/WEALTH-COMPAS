import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Paperclip, Plus, Trash2, Repeat, Split, Send } from 'lucide-react';
import { z } from 'zod';
import { Button, Input, Select, Textarea, MoneyInput, Switch, Icon, InlineAlert, Label, Checkbox } from '@/components/ui';
import { useLedger, useProfile } from '@/db/hooks';
import { db } from '@/db/schema';
import { saveTransaction, saveRecurringRule, stamp, ValidationError, createCategory } from '@/db/repo';
import type { Transaction, TransactionType, Category, RecurrenceFrequency, RemittanceInfo, TransactionSplit } from '@/db/types';
import { today, toISODate, addPeriod, fromISODate } from '@/lib/dates';
import { CURRENCIES, formatMoney, parseMoney } from '@/lib/money';
import { suggestCategory } from '@/domain/importer';
import { findRate } from '@/domain/fx';
import { newId } from '@/lib/id';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import { AccountForm } from './AccountForm';
import { Dialog } from '@/components/ui';

export type FormMode = 'expense' | 'income' | 'transfer' | 'remittance';

const schema = z.object({
  amountMinor: z.number().int().positive('Enter an amount greater than zero.'),
  accountId: z.string().min(1, 'Choose an account.'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
  categoryId: z.string().nullable(),
  merchant: z.string().max(120).optional(),
  description: z.string().max(500).optional(),
});

export function TransactionForm({ mode, initial, onSaved, onCancel, presetProjectId }: { mode: FormMode; initial?: Transaction; onSaved?: (tx: Transaction) => void; onCancel?: () => void; presetProjectId?: string | null }) {
  const { accounts: allAccounts, categories, projects, rates } = useLedger();
  const profile = useProfile();
  const accounts = allAccounts.filter((a) => !a.archived);
  const kind: TransactionType = mode === 'income' ? 'income' : mode === 'transfer' ? 'transfer' : 'expense';
  const cats = useMemo(() => categories.filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense') && !c.archived).sort((a, b) => a.sortOrder - b.sortOrder), [categories, kind]);

  const [amount, setAmount] = useState<number | null>(initial?.amountMinor ?? null);
  const [accountId, setAccountId] = useState(initial?.accountId ?? accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? '');
  const [toAmount, setToAmount] = useState<number | null>(initial?.toAmountMinor ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [date, setDate] = useState(initial?.date ?? today());
  const [merchant, setMerchant] = useState(initial?.merchant ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [tags, setTags] = useState((initial?.tags ?? []).join(', '));
  const [projectId, setProjectId] = useState(initial?.projectId ?? presetProjectId ?? '');
  const [expected, setExpected] = useState(initial?.status === 'expected');
  const [more, setMore] = useState(false);
  const [splitOn, setSplitOn] = useState(!!initial?.splits?.length);
  const [splits, setSplits] = useState<TransactionSplit[]>(initial?.splits ?? []);
  const [recurring, setRecurring] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [isSubscription, setIsSubscription] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [remit, setRemit] = useState<RemittanceInfo>(initial?.remittance ?? { destinationCurrency: 'NGN', destinationAmountMinor: 0, feeMinor: 0, recipient: '', purpose: 'family_support' });
  const [sendAmount, setSendAmount] = useState<number | null>(initial ? initial.amountMinor - (initial.remittance?.feeMinor ?? 0) : null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [newAccount, setNewAccount] = useState(false);
  const [newCategory, setNewCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const account = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const currency = account?.currency ?? profile?.currency ?? 'AED';
  const crossCurrency = mode === 'transfer' && account && toAccount && account.currency !== toAccount.currency;

  useEffect(() => { if (!accountId && accounts[0]) setAccountId(accounts[0].id); }, [accounts, accountId]);
  useEffect(() => { if (mode === 'remittance' && !categoryId) setCategoryId(cats.find((c) => c.key === 'remittances')?.id ?? null); }, [mode, cats, categoryId]);
  useEffect(() => {
    // category suggestion from merchant text (only when nothing chosen yet)
    if (!merchant || categoryId || mode === 'remittance') return;
    const s = suggestCategory(merchant, categories, kind === 'income' ? 'income' : 'expense');
    if (s) setCategoryId(s.id);
  }, [merchant, categoryId, categories, kind, mode]);
  useEffect(() => {
    if (mode === 'remittance') setAmount((sendAmount ?? 0) + (remit.feeMinor ?? 0));
  }, [mode, sendAmount, remit.feeMinor]);
  useEffect(() => {
    // Pre-fill cross-currency amount from a stored manual rate if available
    if (crossCurrency && account && toAccount && amount && toAmount == null) {
      const r = findRate(rates, account.currency, toAccount.currency, date);
      if (r) setToAmount(Math.round(amount * r.rate * 10 ** 0));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crossCurrency, amount]);

  const submit = async () => {
    setErrors({});
    const parsed = schema.safeParse({ amountMinor: amount ?? 0, accountId, date, categoryId: categoryId ?? null, merchant, description });
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const issue of parsed.error.issues) e[String(issue.path[0])] = issue.message;
      setErrors(e); return;
    }
    if (mode === 'transfer' && !toAccountId) { setErrors({ toAccountId: 'Choose the destination account.' }); return; }
    if (mode === 'remittance' && !remit.recipient.trim()) { setErrors({ recipient: 'Who is receiving this money?' }); return; }
    setBusy(true);
    try {
      const attachmentIds: string[] = [...(initial?.attachmentIds ?? [])];
      for (const f of files) {
        if (f.size > 5 * 1024 * 1024) throw new Error('Attachments must be under 5 MB.');
        if (!/^(image\/|application\/pdf)/.test(f.type)) throw new Error('Only images and PDF receipts are accepted.');
        const id = newId();
        await db.attachments.put({ id, name: f.name, mime: f.type, size: f.size, blob: f, createdAt: new Date().toISOString() });
        attachmentIds.push(id);
      }
      const fx = account && profile && account.currency !== profile.currency ? (() => { const r = findRate(rates, account.currency, profile.currency, date); return r ? { baseCurrency: profile.currency, rate: r.rate, baseAmountMinor: Math.round((amount ?? 0) * r.rate), source: 'stored_rate' as const } : null; })() : null;
      const isOwnAccountRemit = mode === 'remittance' && remit.purpose === 'own_account';
      const type: TransactionType = isOwnAccountRemit ? 'transfer' : kind;
      const tx = await saveTransaction({
        id: initial?.id, createdAt: initial?.createdAt,
        type,
        amountMinor: amount!,
        currency,
        accountId,
        toAccountId: type === 'transfer' ? (isOwnAccountRemit ? toAccountId || null : toAccountId) : null,
        toAmountMinor: type === 'transfer' ? (isOwnAccountRemit ? remit.destinationAmountMinor : crossCurrency ? toAmount : null) : null,
        categoryId: type === 'transfer' ? null : categoryId,
        date,
        merchant: mode === 'remittance' ? remit.recipient : merchant || undefined,
        description: description || undefined,
        tags: tags.split(',').map((s) => s.trim()).filter(Boolean),
        projectId: projectId || null,
        splits: splitOn && splits.length > 1 ? splits : null,
        status: expected ? 'expected' : 'cleared',
        remittance: mode === 'remittance' ? { ...remit, recipient: remit.recipient.trim() } : null,
        fx,
        attachmentIds,
        recurringRuleId: initial?.recurringRuleId ?? null,
      });
      if (recurring && !initial) {
        const rule = stamp({
          name: merchant || description || (cats.find((c) => c.id === categoryId)?.name ?? 'Recurring'),
          template: { type: tx.type, amountMinor: tx.amountMinor, currency: tx.currency, accountId: tx.accountId, toAccountId: tx.toAccountId, toAmountMinor: tx.toAmountMinor, categoryId: tx.categoryId, merchant: tx.merchant, description: tx.description, tags: tx.tags, projectId: tx.projectId, splits: tx.splits, status: 'cleared' as const, goalId: null, remittance: tx.remittance, fx: null, liabilityId: null, investmentId: null, quantity: null, principalMinor: null, interestMinor: null, feeMinor: null },
          frequency, interval: 1, nextDate: toISODate(addPeriod(fromISODate(date), frequency, 1)), endDate: null, lastGeneratedDate: date, autoPost: true, active: true, isSubscription,
        });
        await saveRecurringRule(rule);
        await db.transactions.update(tx.id, { recurringRuleId: rule.id });
      }
      toast.success(initial ? 'Transaction updated' : mode === 'income' ? 'Income recorded' : mode === 'transfer' ? 'Transfer recorded' : mode === 'remittance' ? 'Remittance recorded' : 'Expense recorded', `${formatMoney(tx.amountMinor, tx.currency)} · ${account?.name ?? ''}`);
      onSaved?.(tx);
    } catch (e) {
      if (e instanceof ValidationError) setErrors({ form: e.errors.join(' ') });
      else setErrors({ form: e instanceof Error ? e.message : 'Could not save.' });
    } finally { setBusy(false); }
  };

  if (accounts.length === 0 || newAccount) {
    return (
      <div className="space-y-3">
        {accounts.length === 0 && <InlineAlert tone="info" title="First, add an account">An account is where money lives: a bank account, cash in your wallet, or a mobile wallet. You can add more later.</InlineAlert>}
        <AccountForm defaultCurrency={profile?.currency ?? 'AED'} onSaved={(a) => { setAccountId(a.id); setNewAccount(false); }} onCancel={accounts.length ? () => setNewAccount(false) : undefined} />
      </div>
    );
  }

  const splitTotal = splits.reduce((a, s) => a + s.amountMinor, 0);

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}

      {mode === 'remittance' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <MoneyInput label="Amount sent" currency={currency} value={sendAmount} onChange={setSendAmount} autoFocus error={errors.amountMinor} />
            <MoneyInput label="Transfer fee" currency={currency} value={remit.feeMinor} onChange={(v) => setRemit({ ...remit, feeMinor: v ?? 0 })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Destination currency" value={remit.destinationCurrency} onChange={(e) => setRemit({ ...remit, destinationCurrency: e.target.value })}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</Select>
            <MoneyInput label="Amount received" currency={remit.destinationCurrency} value={remit.destinationAmountMinor || null} onChange={(v) => setRemit({ ...remit, destinationAmountMinor: v ?? 0 })} help={sendAmount && remit.destinationAmountMinor ? `Effective rate 1 ${currency} = ${(remit.destinationAmountMinor / (sendAmount || 1)).toFixed(4)} ${remit.destinationCurrency}` : 'From your transfer receipt'} />
          </div>
          <Input label="Recipient" placeholder="e.g. Mum, brother, landlord back home" value={remit.recipient} onChange={(e) => setRemit({ ...remit, recipient: e.target.value })} error={errors.recipient} />
          <Select label="Purpose" value={remit.purpose ?? 'family_support'} onChange={(e) => setRemit({ ...remit, purpose: e.target.value as RemittanceInfo['purpose'] })} help={remit.purpose === 'own_account' ? 'Money sent to your own account abroad is a transfer, not spending.' : 'Counted as Family Support / Remittance spending.'}>
            <option value="family_support">Family support</option><option value="own_account">My own account abroad</option><option value="other">Other</option>
          </Select>
          {remit.purpose === 'own_account' && (
            <Select label="Destination account (yours)" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} error={errors.toAccountId} help="Add the foreign account under Assets & Liabilities if it is not listed.">
              <option value="">Choose…</option>{accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
            </Select>
          )}
          <p className="text-xs text-fg-muted">Total debited: <strong className="tnum">{formatMoney(amount ?? 0, currency)}</strong> (amount + fee)</p>
        </div>
      ) : (
        <MoneyInput label={mode === 'transfer' ? 'Amount to move' : 'Amount'} currency={currency} value={amount} onChange={setAmount} autoFocus={!initial} error={errors.amountMinor} />
      )}

      <div className="grid grid-cols-2 gap-3">
        <Select label={mode === 'transfer' ? 'From account' : mode === 'income' ? 'Receiving account' : 'Paid from'} value={accountId} onChange={(e) => setAccountId(e.target.value)} error={errors.accountId}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
        </Select>
        {mode === 'transfer' ? (
          <Select label="To account" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} error={errors.toAccountId}>
            <option value="">Choose…</option>{accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </Select>
        ) : (
          <Input label="Date" type="date" value={date} max={mode === 'income' && expected ? undefined : undefined} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        )}
      </div>
      {mode === 'transfer' && <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />}
      {crossCurrency && <MoneyInput label={`Amount received in ${toAccount!.currency}`} currency={toAccount!.currency} value={toAmount} onChange={setToAmount} help={amount && toAmount ? `Rate used: 1 ${account!.currency} = ${(toAmount / amount).toFixed(4)} ${toAccount!.currency}. The original amount and this rate are kept with the record.` : 'Enter the exact amount credited to the destination account.'} />}
      <button type="button" onClick={() => setNewAccount(true)} className="text-xs font-medium text-emerald hover:underline">+ Add another account</button>

      {mode !== 'transfer' && mode !== 'remittance' && (
        <div>
          <Label>Category</Label>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
            {cats.map((c) => <CategoryChip key={c.id} c={c} active={categoryId === c.id} onClick={() => setCategoryId(c.id)} />)}
            <button type="button" onClick={() => setNewCategory(true)} className="inline-flex h-9 items-center gap-1 rounded-full border border-dashed border-border-strong px-3 text-xs font-medium text-fg-muted hover:text-fg"><Plus className="h-3.5 w-3.5" />Custom</button>
          </div>
          {errors.categoryId && <p className="mt-1 text-xs text-rose">{errors.categoryId}</p>}
        </div>
      )}

      {mode !== 'remittance' && <Input label={mode === 'income' ? 'Source' : mode === 'transfer' ? 'Note' : 'Merchant or recipient'} hint="optional" placeholder={mode === 'income' ? 'e.g. Employer, client' : mode === 'transfer' ? 'e.g. Monthly savings' : 'e.g. Carrefour, Careem, landlord'} value={merchant} onChange={(e) => setMerchant(e.target.value)} />}

      <button type="button" onClick={() => setMore(!more)} className="flex w-full items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm font-medium" aria-expanded={more}>
        <span>More options</span><ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {more && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-4 overflow-hidden">
            <Textarea label="Description" hint="optional" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Input label="Tags" hint="comma separated" placeholder="e.g. work, ramadan, school" value={tags} onChange={(e) => setTags(e.target.value)} />
            {projects.length > 0 && mode !== 'transfer' && (
              <Select label="Link to project" hint="optional" value={projectId} onChange={(e) => setProjectId(e.target.value)} help="Linked spending shows in the project budget without being counted twice."><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
            )}
            {mode === 'income' && <Switch checked={expected} onChange={setExpected} label="Expected, not yet received" description="Shown as expected income; excluded from balances until you mark it received." />}
            {mode === 'expense' && (
              <div className="rounded-xl border border-border p-3">
                <Switch checked={splitOn} onChange={(v) => { setSplitOn(v); if (v && splits.length === 0) setSplits([{ categoryId: categoryId ?? cats[0]!.id, amountMinor: amount ?? 0 }]); }} label={<span className="flex items-center gap-1.5"><Split className="h-4 w-4" />Split across categories</span>} description="One payment, several categories" />
                {splitOn && (
                  <div className="mt-2 space-y-2">
                    {splits.map((s, i) => (
                      <div key={i} className="flex items-end gap-2">
                        <Select label={i === 0 ? 'Category' : undefined} value={s.categoryId} onChange={(e) => setSplits(splits.map((x, j) => (j === i ? { ...x, categoryId: e.target.value } : x)))} className="flex-1">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
                        <MoneyInput label={i === 0 ? 'Amount' : undefined} currency={currency} value={s.amountMinor || null} onChange={(v) => setSplits(splits.map((x, j) => (j === i ? { ...x, amountMinor: v ?? 0 } : x)))} className="w-36" />
                        <Button variant="ghost" size="icon" aria-label="Remove split" onClick={() => setSplits(splits.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    ))}
                    <div className="flex items-center justify-between text-xs">
                      <button type="button" className="font-medium text-emerald" onClick={() => setSplits([...splits, { categoryId: cats[0]!.id, amountMinor: Math.max(0, (amount ?? 0) - splitTotal) }])}>+ Add split</button>
                      <span className={cn('tnum', splitTotal !== (amount ?? 0) ? 'text-rose' : 'text-fg-muted')}>{formatMoney(splitTotal, currency)} of {formatMoney(amount ?? 0, currency)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            {!initial && (
              <div className="rounded-xl border border-border p-3">
                <Switch checked={recurring} onChange={setRecurring} label={<span className="flex items-center gap-1.5"><Repeat className="h-4 w-4" />Repeat automatically</span>} description="Future entries are posted on schedule" />
                {recurring && (
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <Select label="Every" value={frequency} onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}><option value="weekly">Week</option><option value="biweekly">Two weeks</option><option value="monthly">Month</option><option value="quarterly">Quarter</option><option value="yearly">Year</option></Select>
                    {mode === 'expense' && <div className="pt-6"><Checkbox checked={isSubscription} onChange={setIsSubscription} label="This is a subscription" /></div>}
                  </div>
                )}
              </div>
            )}
            {mode !== 'transfer' && (
              <div>
                <Label hint="images or PDF, max 5 MB">Receipt</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 py-2.5 text-sm text-fg-muted hover:bg-muted">
                  <Paperclip className="h-4 w-4" />{files.length ? files.map((f) => f.name).join(', ') : 'Attach receipt'}
                  <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
                </label>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={busy} size="lg">{initial ? 'Save changes' : mode === 'remittance' ? <><Send className="h-4 w-4" />Record remittance</> : 'Save'}</Button>
      </div>

      <Dialog open={newCategory} onClose={() => setNewCategory(false)} title="New category" size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={() => setNewCategory(false)}>Cancel</Button><Button onClick={async () => { if (!newCatName.trim()) return; const c = await createCategory({ name: newCatName.trim(), kind: kind === 'income' ? 'income' : 'expense', icon: 'Star', color: '#64748b', essential: false }); setCategoryId(c.id); setNewCategory(false); setNewCatName(''); }}>Create</Button></>}>
        <Input label="Category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} autoFocus />
      </Dialog>
    </form>
  );
}

export function CategoryChip({ c, active, onClick }: { c: Category; active: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors', active ? 'border-emerald bg-emerald-50 text-emerald dark:bg-emerald/20 dark:text-emerald-100' : 'border-border bg-elev text-fg-muted hover:border-border-strong hover:text-fg')}>
      <Icon name={c.icon} className="h-3.5 w-3.5" style={{ color: active ? undefined : c.color }} />{c.name}
    </button>
  );
}

export function parseTags(s: string) { return s.split(',').map((x) => x.trim()).filter(Boolean); }
export { parseMoney };
