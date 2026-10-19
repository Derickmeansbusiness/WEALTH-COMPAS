import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { CreditCard, Plus, Pencil, Trash2, Banknote, AlertTriangle, CheckCircle2, Bell, BellOff, Lock, Unlock, Info, Calculator } from 'lucide-react';
import { Button, Card, CardHeader, Dialog, ConfirmDialog, EmptyState, InlineAlert, Money, PageHeader, Skeleton, Badge, ProgressBar, Input, Select, Textarea, MoneyInput, Slider, Stat } from '@/components/ui';
import { MultiLine } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { saveLiability, saveTransaction, deleteTransaction, saveReminder, remove, stamp } from '@/db/repo';
import { db } from '@/db/schema';
import type { Liability, LiabilityType, PaymentFrequency, Reminder, Transaction } from '@/db/types';
import { paymentsForLiability, monthlyMinimum, simulatePayoff, debtToInput, type PayoffResult } from '@/domain/debts';
import { consolidate } from '@/domain/fx';
import { CURRENCIES, formatMoney } from '@/lib/money';
import { today, formatDate, toISODate, addPeriod, fromISODate, addMonths, monthKey } from '@/lib/dates';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';

const TYPES: { value: LiabilityType; label: string }[] = [
  { value: 'personal_loan', label: 'Personal loan' }, { value: 'credit_card', label: 'Credit card' }, { value: 'mortgage', label: 'Mortgage' }, { value: 'car_loan', label: 'Car loan' },
  { value: 'business_loan', label: 'Business loan (personally owed)' }, { value: 'family_debt', label: 'Family / friend debt' }, { value: 'other', label: 'Other' },
];
const FREQ: { value: PaymentFrequency; label: string }[] = [{ value: 'weekly', label: 'Weekly' }, { value: 'biweekly', label: 'Every two weeks' }, { value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'yearly', label: 'Yearly' }];
const PERIODS_PER_YEAR: Record<PaymentFrequency, number> = { weekly: 52, biweekly: 26, monthly: 12, quarterly: 4, yearly: 1 };

function nextDueFromDay(day: number | null | undefined): string | null {
  if (!day) return null;
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28));
  if (d < now) d = addMonths(d, 1);
  return toISODate(d);
}

export default function DebtsPage() {
  const f = useFinance();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Liability | null | 'new'>(null);
  const [paying, setPaying] = useState<Liability | null>(null);
  const [deleting, setDeleting] = useState<Liability | null>(null);
  const reduce = useReducedMotion();
  useEffect(() => { if (params.get('new') === '1') { setEditing('new'); setParams({}, { replace: true }); } }, [params, setParams]);

  const open = f.debtStates.filter((d) => d.balanceMinor > 0 || !d.liability.closedAt);
  const closed = f.liabilities.filter((l) => l.closedAt);
  const cur = f.currency;
  const total = consolidate(open.map((d) => ({ minor: d.balanceMinor, currency: d.liability.currency })), cur, f.rates);
  const minimums = consolidate(open.filter((d) => d.balanceMinor > 0).map((d) => ({ minor: monthlyMinimum(d.liability), currency: d.liability.currency })), cur, f.rates);
  const highest = [...open].filter((d) => d.balanceMinor > 0).sort((a, b) => b.liability.interestRateAnnual - a.liability.interestRateAnnual)[0];
  const tdy = today();
  const overdue = open.filter((d) => d.balanceMinor > 0 && d.liability.nextDueDate && d.liability.nextDueDate < tdy);
  const thisMonth = monthKey(tdy);
  const paidThisMonth = f.transactions.filter((t) => t.type === 'debt_payment' && t.status === 'cleared' && monthKey(t.date) === thisMonth);
  const paidTotal = consolidate(paidThisMonth.map((t) => ({ minor: t.amountMinor, currency: t.currency })), cur, f.rates);
  const fade = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.4, ease: [0.16, 1, 0.3, 1] as const } });

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-48" /><div className="grid gap-3 sm:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-64" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Protect your money" title="Debt Manager" subtitle="Track what you owe, record repayments correctly, and see the fastest way out." actions={<><Button variant="outline" onClick={() => open.length && setPaying(open[0]!.liability)} disabled={!open.length}><Banknote className="h-4 w-4" />Record payment</Button><Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add debt</Button></>} />

      {overdue.length > 0 && <InlineAlert tone="danger" title={`${overdue.length} payment${overdue.length > 1 ? 's' : ''} overdue`}>{overdue.map((d) => `${d.liability.name} (due ${formatDate(d.liability.nextDueDate!, f.locale)})`).join(', ')}. Record the payment if it was made, or update the due date.</InlineAlert>}

      <motion.div {...fade(0)} className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label="Total outstanding" value={<Money minor={total.totalMinor} currency={cur} animate />} sub={total.unconverted.length ? `+ ${total.unconverted.map((u) => formatMoney(u.minor, u.currency)).join(', ')} unconverted` : `${open.filter((d) => d.balanceMinor > 0).length} open debt${open.length === 1 ? '' : 's'}`} />
        <Stat label="Monthly minimums" value={<Money minor={minimums.totalMinor} currency={cur} />} sub={f.curTotals.incomeMinor > 0 ? `${((minimums.totalMinor / f.curTotals.incomeMinor) * 100).toFixed(0)}% of this month's income` : 'Record income to compare'} />
        <Stat label="Highest rate" value={highest ? `${highest.liability.interestRateAnnual}%` : '—'} sub={highest ? highest.liability.name : 'No open debts'} />
        <Stat label="Paid this month" value={<Money minor={paidTotal.totalMinor} currency={cur} />} sub={`${paidThisMonth.length} payment${paidThisMonth.length === 1 ? '' : 's'}`} tone={paidTotal.totalMinor > 0 ? 'up' : undefined} />
      </motion.div>

      {open.length === 0 && closed.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-6 w-6" />} title="No debts recorded" body="Add loans, credit cards or money owed to family. Repayments are then tracked properly: principal lowers the balance, interest counts as spending." action={<Button onClick={() => setEditing('new')}>Add a debt</Button>} />
      ) : (
        <motion.ul {...fade(1)} className="grid gap-3 lg:grid-cols-2">
          {open.map((d) => <DebtCard key={d.liability.id} f={f} liability={d.liability} balance={d.balanceMinor} onEdit={() => setEditing(d.liability)} onPay={() => setPaying(d.liability)} onDelete={() => setDeleting(d.liability)} />)}
        </motion.ul>
      )}

      {open.filter((d) => d.balanceMinor > 0).length > 0 && <motion.div {...fade(2)}><Simulator f={f} /></motion.div>}

      {closed.length > 0 && (
        <Card>
          <CardHeader title="Closed debts" subtitle="Paid off or no longer owed" icon={<CheckCircle2 className="h-4.5 w-4.5" />} />
          <ul className="divide-y divide-border">{closed.map((l) => <li key={l.id} className="flex items-center justify-between py-2 text-sm"><span>{l.name} · <span className="text-fg-muted">{l.creditor}</span></span><div className="flex gap-1"><Button variant="ghost" size="sm" onClick={async () => { await saveLiability({ ...l, closedAt: null }); toast.success('Debt reopened'); }}><Unlock className="h-3.5 w-3.5" />Reopen</Button><Button variant="ghost" size="sm" className="text-rose" onClick={() => setDeleting(l)}><Trash2 className="h-3.5 w-3.5" /></Button></div></li>)}</ul>
        </Card>
      )}

      <Card>
        <CardHeader title="How repayments are recorded" icon={<Info className="h-4.5 w-4.5" />} />
        <ul className="list-disc space-y-1 pl-4 text-sm text-fg-muted">
          <li><strong className="text-fg">Principal</strong> reduces the amount you owe and your cash. It is not spending, it is moving money from one side of your balance sheet to the other.</li>
          <li><strong className="text-fg">Interest and fees</strong> are the cost of borrowing and count as spending under "Debt Interest &amp; Fees".</li>
          <li>Your statement shows the exact split. The estimate offered in the payment form is only a starting point.</li>
        </ul>
      </Card>

      {editing && <LiabilityDialog initial={editing === 'new' ? undefined : editing} defaultCurrency={cur} onClose={() => setEditing(null)} />}
      {paying && <PaymentDialog f={f} liability={paying} onClose={() => setPaying(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={deleting ? `Delete ${deleting.name}?` : ''} body={deleting ? `${paymentsForLiability(deleting, f.transactions).length} recorded payments will also be deleted, which changes your account balances and spending history. Prefer "Close" if the debt is simply paid off.` : ''}
        onConfirm={async () => {
          if (!deleting) return;
          const l = deleting;
          await db.transaction('rw', [db.transactions, db.liabilities, db.reminders, db.goalContributions, db.syncQueue, db.syncMeta, db.attachments], async () => {
            for (const t of f.transactions.filter((t) => t.liabilityId === l.id)) await deleteTransaction(t.id);
            for (const r of f.reminders.filter((r) => r.linkedType === 'liability' && r.linkedId === l.id)) await remove('reminders', r.id);
            await remove('liabilities', l.id);
          });
          toast.success('Debt deleted');
        }} />
    </div>
  );
}

type F = ReturnType<typeof useFinance>;

function DebtCard({ f, liability: l, balance, onEdit, onPay, onDelete }: { f: F; liability: Liability; balance: number; onEdit: () => void; onPay: () => void; onDelete: () => void }) {
  const payments = paymentsForLiability(l, f.transactions);
  const [showHistory, setShowHistory] = useState(false);
  const [deletingPayment, setDeletingPayment] = useState<Transaction | null>(null);
  const paidPrincipal = payments.filter((p) => p.status === 'cleared').reduce((a, p) => a + (p.principalMinor ?? 0), 0);
  const progress = l.openingBalanceMinor > 0 ? Math.min(1, paidPrincipal / l.openingBalanceMinor) : 0;
  const overdue = balance > 0 && !!l.nextDueDate && l.nextDueDate < today();
  const reminder = f.reminders.find((r) => r.linkedType === 'liability' && r.linkedId === l.id && !r.done);
  const paidOff = balance <= 0;
  const toggleReminder = async () => {
    if (reminder) { await remove('reminders', reminder.id); toast.info('Reminder removed'); return; }
    if (!l.nextDueDate) { toast.error('Set a due day first', 'Edit the debt and choose the day of the month the payment is due.'); return; }
    await saveReminder(stamp({ type: 'debt' as const, title: `${l.name} payment due`, dueDate: l.nextDueDate, amountMinor: l.minimumPaymentMinor, currency: l.currency, linkedType: 'liability' as const, linkedId: l.id, done: false, recurrence: l.frequency }) as Reminder);
    toast.success('Reminder set', 'Shown in the app under Upcoming bills. Wealth Compass does not send phone notifications.');
  };
  return (
    <li className={cn('card p-4', overdue && 'border-rose/40')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display font-semibold">{l.name}</p>
          <p className="truncate text-xs text-fg-muted">{l.creditor}</p>
          <div className="mt-1 flex flex-wrap gap-1.5"><Badge>{TYPES.find((t) => t.value === l.type)?.label ?? l.type}</Badge><Badge tone={l.interestRateAnnual >= 15 ? 'danger' : l.interestRateAnnual > 0 ? 'warning' : 'success'}>{l.interestRateAnnual}% APR</Badge>{paidOff && <Badge tone="success">Paid off</Badge>}{overdue && <Badge tone="danger">Overdue</Badge>}</div>
        </div>
        <div className="text-right"><p className="font-display text-xl font-bold tnum"><Money minor={balance} currency={l.currency} /></p><p className="text-[11px] text-fg-muted">of {formatMoney(l.openingBalanceMinor, l.currency)}</p></div>
      </div>
      <div className="mt-3"><div className="mb-1 flex justify-between text-xs text-fg-muted"><span>{Math.round(progress * 100)}% of principal repaid</span><span className="tnum">{formatMoney(paidPrincipal, l.currency)}</span></div><ProgressBar value={progress} tone={paidOff ? 'emerald' : 'navy'} label={`${l.name} repayment progress`} /></div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
        <div><dt className="text-fg-muted">Minimum</dt><dd className="font-medium tnum">{formatMoney(l.minimumPaymentMinor, l.currency)} <span className="font-normal text-fg-muted">{FREQ.find((x) => x.value === l.frequency)?.label.toLowerCase()}</span></dd></div>
        <div><dt className="text-fg-muted">Next due</dt><dd className={cn('font-medium', overdue && 'text-rose')}>{l.nextDueDate ? formatDate(l.nextDueDate, f.locale) : '—'}</dd></div>
        <div><dt className="text-fg-muted">Target payoff</dt><dd className="font-medium">{l.targetPayoffDate ? formatDate(l.targetPayoffDate, f.locale) : '—'}</dd></div>
        <div><dt className="text-fg-muted">Payments</dt><dd className="font-medium">{payments.length}</dd></div>
      </dl>
      {l.notes && <p className="mt-2 text-xs text-fg-muted">{l.notes}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {!paidOff && <Button size="sm" onClick={onPay}><Banknote className="h-3.5 w-3.5" />Record payment</Button>}
        <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" />Edit</Button>
        <Button variant="outline" size="sm" onClick={toggleReminder} aria-pressed={!!reminder}>{reminder ? <><BellOff className="h-3.5 w-3.5" />Reminder on</> : <><Bell className="h-3.5 w-3.5" />Remind me</>}</Button>
        <Button variant="ghost" size="sm" onClick={async () => { await saveLiability({ ...l, closedAt: new Date().toISOString() }); toast.success('Debt closed'); }}><Lock className="h-3.5 w-3.5" />Close</Button>
        <Button variant="ghost" size="sm" className="text-rose" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
      {payments.length > 0 && (
        <div className="mt-3 border-t border-border pt-2">
          <button type="button" className="text-xs font-medium text-emerald" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>{showHistory ? 'Hide' : 'Show'} repayment history ({payments.length})</button>
          {showHistory && (
            <ul className="mt-2 space-y-1 text-xs">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="text-fg-muted">{formatDate(p.date, f.locale)}{p.status === 'expected' ? ' · expected' : ''}</span>
                  <span className="tnum">{formatMoney(p.amountMinor, p.currency)} <span className="text-fg-muted">(principal {formatMoney(p.principalMinor ?? 0, p.currency)}{(p.interestMinor ?? 0) + (p.feeMinor ?? 0) > 0 ? `, interest/fees ${formatMoney((p.interestMinor ?? 0) + (p.feeMinor ?? 0), p.currency)}` : ''})</span></span>
                  <button type="button" aria-label="Delete payment" className="rounded p-1 text-fg-subtle hover:text-rose" onClick={() => setDeletingPayment(p)}><Trash2 className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ConfirmDialog open={!!deletingPayment} onClose={() => setDeletingPayment(null)} title="Delete this payment?" body="The debt balance and the paying account will be restored as if it never happened." onConfirm={async () => { if (deletingPayment) { await deleteTransaction(deletingPayment.id); toast.success('Payment deleted'); } }} />
    </li>
  );
}

function LiabilityDialog({ initial, defaultCurrency, onClose }: { initial?: Liability; defaultCurrency: string; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<LiabilityType>(initial?.type ?? 'personal_loan');
  const [creditor, setCreditor] = useState(initial?.creditor ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [balance, setBalance] = useState<number | null>(initial?.openingBalanceMinor ?? null);
  const [openingDate, setOpeningDate] = useState(initial?.openingDate ?? today());
  const [rate, setRate] = useState(initial ? String(initial.interestRateAnnual) : '');
  const [minimum, setMinimum] = useState<number | null>(initial?.minimumPaymentMinor ?? null);
  const [frequency, setFrequency] = useState<PaymentFrequency>(initial?.frequency ?? 'monthly');
  const [dueDay, setDueDay] = useState(initial?.dueDay ? String(initial.dueDay) : '');
  const [target, setTarget] = useState(initial?.targetPayoffDate ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Give this debt a name.';
    if (balance == null || balance <= 0) e.balance = 'Enter the amount currently owed.';
    const r = Number(rate.replace(',', '.'));
    if (rate === '' || !Number.isFinite(r) || r < 0 || r > 200) e.rate = 'Enter the annual interest rate (0 if interest-free).';
    if (minimum == null || minimum < 0) e.minimum = 'Enter the regular payment amount.';
    const dd = dueDay ? Number(dueDay) : null;
    if (dd != null && (dd < 1 || dd > 31)) e.dueDay = 'Day must be between 1 and 31.';
    if (Object.keys(e).length) { setErrors(e); return; }
    setBusy(true);
    try {
      const nextDueDate = dd ? nextDueFromDay(dd) : initial?.nextDueDate ?? null;
      const rec: Liability = initial
        ? { ...initial, name: name.trim(), type, creditor: creditor.trim(), currency, openingBalanceMinor: balance!, openingDate, interestRateAnnual: r, minimumPaymentMinor: minimum!, frequency, dueDay: dd, nextDueDate, targetPayoffDate: target || null, notes: notes || undefined }
        : (stamp({ name: name.trim(), type, creditor: creditor.trim(), currency, openingBalanceMinor: balance!, openingDate, interestRateAnnual: r, minimumPaymentMinor: minimum!, frequency, dueDay: dd, nextDueDate, targetPayoffDate: target || null, notes: notes || undefined, closedAt: null }) as Liability);
      await saveLiability(rec);
      toast.success(initial ? 'Debt updated' : 'Debt added', `${rec.name} · ${formatMoney(rec.openingBalanceMinor, rec.currency)}`);
      onClose();
    } catch (err) { setErrors({ form: err instanceof Error ? err.message : 'Could not save' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title={initial ? 'Edit debt' : 'Add a debt'} description="Only you can see this. Interest-free family debts are welcome too." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{initial ? 'Save' : 'Add debt'}</Button></>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
        <Input label="Name" placeholder="e.g. Car loan, Visa card, Loan from uncle" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" value={type} onChange={(e) => setType(e.target.value as LiabilityType)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>
          <Input label="Creditor" placeholder="Bank, shop, person" value={creditor} onChange={(e) => setCreditor(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</Select>
          <Input label="Balance as of" type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} />
        </div>
        <MoneyInput label={initial ? 'Opening balance' : 'Amount owed today'} currency={currency} value={balance} onChange={setBalance} error={errors.balance} help={initial ? 'Payments recorded since are subtracted from this.' : undefined} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Interest rate (APR %)" inputMode="decimal" placeholder="e.g. 9.5 or 0" value={rate} onChange={(e) => setRate(e.target.value)} error={errors.rate} />
          <Select label="Payment frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}>{FREQ.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Minimum / regular payment" currency={currency} value={minimum} onChange={setMinimum} error={errors.minimum} />
          <Input label="Due day of month" hint="optional" inputMode="numeric" placeholder="1–31" value={dueDay} onChange={(e) => setDueDay(e.target.value)} error={errors.dueDay} />
        </div>
        <Input label="Target payoff date" hint="optional" type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
        <Textarea label="Notes" hint="optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>
    </Dialog>
  );
}

function PaymentDialog({ f, liability: initialLiability, onClose }: { f: F; liability: Liability; onClose: () => void }) {
  const openDebts = f.debtStates.filter((d) => d.balanceMinor > 0);
  const [liabilityId, setLiabilityId] = useState(initialLiability.id);
  const l = f.liabilities.find((x) => x.id === liabilityId) ?? initialLiability;
  const balance = f.debtStates.find((d) => d.liability.id === l.id)?.balanceMinor ?? 0;
  const accounts = f.accounts.filter((a) => !a.archived && a.currency === l.currency);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [date, setDate] = useState(today());
  const estInterest = Math.round((balance * l.interestRateAnnual) / 100 / PERIODS_PER_YEAR[l.frequency]);
  const [total, setTotal] = useState<number | null>(Math.min(l.minimumPaymentMinor, balance + estInterest) || null);
  const [interest, setInterest] = useState<number | null>(estInterest);
  const [fee, setFee] = useState<number | null>(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setInterest(estInterest); setTotal(Math.min(l.minimumPaymentMinor, balance + estInterest) || null); setAccountId(f.accounts.find((a) => !a.archived && a.currency === l.currency)?.id ?? ''); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [liabilityId]);
  const principal = (total ?? 0) - (interest ?? 0) - (fee ?? 0);
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!accountId) e.accountId = `Add an account in ${l.currency} first (Assets & Liabilities → Accounts).`;
    if (total == null || total <= 0) e.total = 'Enter the amount paid.';
    if (principal < 0) e.interest = 'Interest + fees cannot exceed the total paid.';
    if (principal > balance) e.total = `Principal (${formatMoney(principal, l.currency)}) is more than the remaining balance (${formatMoney(balance, l.currency)}).`;
    if (Object.keys(e).length) { setErrors(e); return; }
    setBusy(true);
    try {
      await saveTransaction({ type: 'debt_payment', amountMinor: total!, currency: l.currency, accountId, date, liabilityId: l.id, principalMinor: principal, interestMinor: interest ?? 0, feeMinor: fee ?? 0, categoryId: f.debtInterestCat?.id ?? null, merchant: `${l.name} payment`, description: `Payment to ${l.creditor}` });
      const nextDueDate = l.nextDueDate ? toISODate(addPeriod(fromISODate(l.nextDueDate), l.frequency, 1)) : null;
      const closedAt = balance - principal <= 0 ? new Date().toISOString() : l.closedAt ?? null;
      await saveLiability({ ...l, nextDueDate, closedAt });
      if (closedAt && !l.closedAt) toast.celebrate(`${l.name} is paid off!`, 'That is real progress. The debt has been closed.');
      else toast.success('Payment recorded', `Principal ${formatMoney(principal, l.currency)} · interest/fees ${formatMoney((interest ?? 0) + (fee ?? 0), l.currency)}`);
      onClose();
    } catch (err) { setErrors({ form: err instanceof Error ? err.message : 'Could not save' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title="Record a debt payment" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Record payment</Button></>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
        <Select label="Debt" value={liabilityId} onChange={(e) => setLiabilityId(e.target.value)}>{openDebts.map((d) => <option key={d.liability.id} value={d.liability.id}>{d.liability.name} · {formatMoney(d.balanceMinor, d.liability.currency)}</option>)}</Select>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Paid from" value={accountId} onChange={(e) => setAccountId(e.target.value)} error={errors.accountId}>{accounts.length === 0 && <option value="">No {l.currency} account</option>}{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <MoneyInput label="Total paid" currency={l.currency} value={total} onChange={setTotal} error={errors.total} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Interest portion" currency={l.currency} value={interest} onChange={setInterest} error={errors.interest} help={l.interestRateAnnual > 0 ? `Estimate: ${formatMoney(estInterest, l.currency)} (balance × ${l.interestRateAnnual}% ÷ ${PERIODS_PER_YEAR[l.frequency]}). Correct it from your statement.` : 'Interest-free debt'} />
          <MoneyInput label="Fees" currency={l.currency} value={fee} onChange={setFee} />
        </div>
        <div className={cn('rounded-2xl p-3 text-sm', principal < 0 ? 'bg-rose-soft text-rose' : 'bg-emerald-50 dark:bg-emerald/10')}>
          <p>Principal repaid: <strong className="tnum">{formatMoney(Math.max(0, principal), l.currency)}</strong> → balance after: <strong className="tnum">{formatMoney(Math.max(0, balance - Math.max(0, principal)), l.currency)}</strong></p>
          <p className="mt-1 text-xs text-fg-muted">Principal lowers the debt; interest and fees are recorded as spending under Debt Interest &amp; Fees.</p>
        </div>
      </form>
    </Dialog>
  );
}

function Simulator({ f }: { f: F }) {
  const cur = f.currency;
  const sameCurrency = f.debtStates.filter((d) => d.balanceMinor > 0 && d.liability.currency === cur);
  const foreign = f.debtStates.filter((d) => d.balanceMinor > 0 && d.liability.currency !== cur);
  const inputs = useMemo(() => sameCurrency.map((d) => debtToInput(d.liability, d.balanceMinor)), [sameCurrency]);
  const minimums = inputs.reduce((a, d) => a + d.minimumMonthlyMinor, 0);
  const [extra, setExtra] = useState(0);
  const [view, setView] = useState<'snowball' | 'avalanche'>('avalanche');
  const snow = useMemo(() => simulatePayoff(inputs, 'snowball', extra), [inputs, extra]);
  const aval = useMemo(() => simulatePayoff(inputs, 'avalanche', extra), [inputs, extra]);
  const baseline = useMemo(() => simulatePayoff(inputs, 'avalanche', 0), [inputs]);
  const chart = useMemo(() => {
    const len = Math.max(snow.schedule.length, aval.schedule.length);
    const sum = (r: PayoffResult, i: number) => { const m = r.schedule[i]; return m ? Object.values(m.balances).reduce((a, b) => a + b, 0) : 0; };
    const pts = [];
    for (let i = 0; i < len; i += Math.max(1, Math.floor(len / 60))) pts.push({ label: `M${i + 1}`, snowball: sum(snow, i), avalanche: sum(aval, i) });
    return pts;
  }, [snow, aval]);
  const incomeRef = f.prevTotals.incomeMinor > 0 ? f.prevTotals.incomeMinor : f.curTotals.incomeMinor;
  const room = incomeRef - f.essentialMonthly;
  const tight = incomeRef > 0 && minimums + extra > room;
  if (inputs.length === 0) return null;
  const chosen = view === 'snowball' ? snow : aval;
  const saved = baseline.feasible && chosen.feasible ? baseline.totalInterestMinor - chosen.totalInterestMinor : null;
  const fmtMonths = (m: number) => (m >= 12 ? `${Math.floor(m / 12)}y ${m % 12}m` : `${m}m`);
  return (
    <Card>
      <CardHeader title="Repayment simulator" subtitle="Compare the two classic strategies with the same monthly budget" icon={<Calculator className="h-4.5 w-4.5" />} />
      {foreign.length > 0 && <p className="mb-3 text-xs text-fg-muted">Debts in other currencies ({foreign.map((d) => d.liability.name).join(', ')}) are left out of the simulation.</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <Slider label="Extra payment each month" value={extra} min={0} max={Math.max(10000, minimums * 3)} step={Math.max(100, Math.round(minimums / 40 / 100) * 100)} onChange={setExtra} format={(v) => formatMoney(v, cur, { locale: f.locale })} />
          <p className="text-xs text-fg-muted">Minimums total {formatMoney(minimums, cur)} per month; the simulation pays {formatMoney(minimums + extra, cur)} until everything is cleared, rolling freed-up payments into the next debt.</p>
          {tight && <InlineAlert tone="warning" title="Check this leaves room for essentials">Based on your records, income of {formatMoney(incomeRef, cur)} minus essential spending of about {formatMoney(f.essentialMonthly, cur)} leaves {formatMoney(Math.max(0, room), cur)}. The plan uses {formatMoney(minimums + extra, cur)}. Choose an amount you can sustain.</InlineAlert>}
          <div className="grid grid-cols-2 gap-3">
            {([['snowball', snow], ['avalanche', aval]] as const).map(([k, r]) => (
              <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k} className={cn('rounded-2xl border p-3 text-left transition-colors', view === k ? 'border-emerald bg-emerald-50 dark:bg-emerald/15' : 'border-border hover:bg-muted')}>
                <p className="font-display text-sm font-semibold capitalize">{k}</p>
                <p className="text-[11px] text-fg-muted">{k === 'snowball' ? 'Smallest balance first — quick wins' : 'Highest rate first — least interest'}</p>
                {r.feasible ? <><p className="mt-2 font-display text-lg font-bold tnum">{fmtMonths(r.months)}</p><p className="text-xs text-fg-muted">interest {formatMoney(r.totalInterestMinor, cur)}</p></> : <p className="mt-2 flex items-center gap-1 text-xs text-rose"><AlertTriangle className="h-3.5 w-3.5" />Not feasible</p>}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {chosen.feasible ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-muted p-3"><p className="text-[11px] text-fg-muted">Debt-free in</p><p className="font-display font-bold tnum">{fmtMonths(chosen.months)}</p></div>
                <div className="rounded-2xl bg-muted p-3"><p className="text-[11px] text-fg-muted">Total interest</p><p className="font-display font-bold tnum">{formatMoney(chosen.totalInterestMinor, cur, { compact: true })}</p></div>
                <div className="rounded-2xl bg-muted p-3"><p className="text-[11px] text-fg-muted">Saved vs minimums</p><p className={cn('font-display font-bold tnum', saved != null && saved > 0 && 'text-emerald')}>{saved == null ? '—' : formatMoney(saved, cur, { compact: true })}</p></div>
              </div>
              <MultiLine data={chart} lines={[{ key: 'avalanche', name: 'Avalanche', color: '#087f63' }, { key: 'snowball', name: 'Snowball', color: '#d9bc76', dashed: true }]} currency={cur} height={180} />
              <div><p className="mb-1 text-xs font-medium text-fg-muted">Payoff order ({view})</p><ol className="flex flex-wrap gap-1.5">{chosen.payoffOrder.map((p, i) => <li key={p.id} className="rounded-full bg-muted px-2.5 py-1 text-xs"><span className="font-semibold">{i + 1}.</span> {p.name} <span className="text-fg-muted">· month {p.month}</span></li>)}</ol></div>
            </>
          ) : <InlineAlert tone="danger" title="This plan never clears the debt">{chosen.message}</InlineAlert>}
          <p className="text-[11px] text-fg-muted">Assumes interest accrues monthly at APR ÷ 12 and payments stay constant. Real statements may differ slightly.</p>
        </div>
      </div>
    </Card>
  );
}


