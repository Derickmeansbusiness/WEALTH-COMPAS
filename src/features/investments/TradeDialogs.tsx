import { useState } from 'react';
import { Button, Dialog, Input, MoneyInput, Select, Textarea, InlineAlert } from '@/components/ui';
import { saveTransaction, saveValuation, stamp, ValidationError } from '@/db/repo';
import type { Account, Category, Investment, InvestmentValuation, Transaction, TransactionType } from '@/db/types';
import { today } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { toast } from '@/store/toast';

export type TradeKind = 'buy' | 'sell' | 'income';

const TITLES: Record<TradeKind, string> = { buy: 'Record purchase', sell: 'Record sale', income: 'Record dividend or interest' };

export function TradeDialog({ kind, open, onClose, investment, accounts, categories, initial, heldQuantity }: {
  kind: TradeKind; open: boolean; onClose: () => void; investment: Investment; accounts: Account[]; categories: Category[]; initial?: Transaction; heldQuantity?: number;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={initial ? `Edit ${TITLES[kind].replace('Record ', '')}` : TITLES[kind]} description={investment.name} size="md">
      {open && <TradeForm key={initial?.id ?? kind} kind={kind} onClose={onClose} investment={investment} accounts={accounts} categories={categories} initial={initial} heldQuantity={heldQuantity} />}
    </Dialog>
  );
}

function TradeForm({ kind, onClose, investment, accounts, categories, initial, heldQuantity }: { kind: TradeKind; onClose: () => void; investment: Investment; accounts: Account[]; categories: Category[]; initial?: Transaction; heldQuantity?: number }) {
  const sameCurrencyAccounts = accounts.filter((a) => !a.archived && a.currency === investment.currency);
  const [amount, setAmount] = useState<number | null>(initial?.amountMinor ?? null);
  const [quantity, setQuantity] = useState(initial?.quantity == null ? (kind === 'income' ? '' : '1') : String(initial.quantity));
  const [fee, setFee] = useState<number | null>(initial?.feeMinor ?? 0);
  const [date, setDate] = useState(initial?.date ?? today());
  const [accountId, setAccountId] = useState(initial?.accountId ?? '');
  const [incomeType, setIncomeType] = useState<'dividends' | 'interest'>(() => (initial?.categoryId && categories.find((c) => c.id === initial.categoryId)?.key === 'interest' ? 'interest' : 'dividends'));
  const [note, setNote] = useState(initial?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErrors({});
    if (!amount || amount <= 0) { setErrors({ amount: 'Enter an amount greater than zero.' }); return; }
    const q = quantity.trim() === '' ? null : Number(quantity);
    if (kind !== 'income' && (q == null || !Number.isFinite(q) || q <= 0)) { setErrors({ quantity: 'Enter the number of units (use 1 if the investment has no units).' }); return; }
    if (kind === 'sell' && heldQuantity != null && q != null && q > heldQuantity + 1e-9) { setErrors({ quantity: `You hold ${heldQuantity} units; you cannot sell more than that.` }); return; }
    setBusy(true);
    try {
      const type: TransactionType = kind === 'buy' ? 'investment_buy' : kind === 'sell' ? 'investment_sell' : 'investment_income';
      const cat = kind === 'income' ? categories.find((c) => c.key === incomeType && c.kind === 'income') : undefined;
      const tx = await saveTransaction({
        id: initial?.id, createdAt: initial?.createdAt,
        type,
        amountMinor: amount,
        currency: investment.currency,
        accountId: accountId || null,
        investmentId: investment.id,
        quantity: kind === 'income' ? null : q,
        feeMinor: kind === 'income' ? 0 : (fee ?? 0),
        categoryId: cat?.id ?? null,
        date,
        description: note || undefined,
        merchant: investment.name,
        tags: initial?.tags ?? ['investment'],
        status: 'cleared',
      });
      toast.success(kind === 'buy' ? 'Purchase recorded' : kind === 'sell' ? 'Sale recorded' : 'Income recorded', `${formatMoney(tx.amountMinor, tx.currency)} · ${investment.name}`);
      onClose();
    } catch (e) {
      setErrors({ form: e instanceof ValidationError ? e.errors.join(' ') : e instanceof Error ? e.message : 'Could not save.' });
    } finally { setBusy(false); }
  };

  const cashLabel = kind === 'buy' ? 'Paid from account' : 'Received into account';
  const totalCash = (amount ?? 0) + (kind === 'buy' ? (fee ?? 0) : -(fee ?? 0));

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
      <MoneyInput label={kind === 'buy' ? 'Amount invested' : kind === 'sell' ? 'Gross sale proceeds' : 'Amount received'} currency={investment.currency} value={amount} onChange={setAmount} error={errors.amount} autoFocus />
      {kind !== 'income' && (
        <div className="grid grid-cols-2 gap-3">
          <Input label="Units / quantity" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} error={errors.quantity} help={kind === 'sell' && heldQuantity != null ? `Held: ${heldQuantity}` : 'Use 1 for a single asset like a gold bar or a property share.'} />
          <MoneyInput label="Fees" currency={investment.currency} value={fee} onChange={setFee} help={kind === 'buy' ? 'Added to cost basis' : 'Deducted from proceeds'} />
        </div>
      )}
      {kind === 'income' && (
        <Select label="Income type" value={incomeType} onChange={(e) => setIncomeType(e.target.value as 'dividends' | 'interest')}>
          <option value="dividends">Dividend</option><option value="interest">Interest</option>
        </Select>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Select label={cashLabel} hint="optional" value={accountId} onChange={(e) => setAccountId(e.target.value)} help={accountId ? undefined : kind === 'buy' ? 'No account: recorded without cash movement (e.g. a holding you already own).' : 'No account: recorded without cash movement.'}>
          <option value="">No cash movement</option>
          {sameCurrencyAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
        </Select>
      </div>
      {sameCurrencyAccounts.length === 0 && accounts.length > 0 && <p className="text-xs text-fg-muted">Only accounts in {investment.currency} can settle this trade. Add one under Assets &amp; Liabilities if needed.</p>}
      <Textarea label="Note" hint="optional" value={note} onChange={(e) => setNote(e.target.value)} />
      {kind !== 'income' && amount != null && amount > 0 && <p className="text-xs text-fg-muted">{kind === 'buy' ? 'Total cash out' : 'Net cash in'}: <strong className="tnum">{formatMoney(Math.max(0, totalCash), investment.currency)}</strong>{kind === 'buy' ? ' (amount + fees, added to cost basis)' : ' (proceeds − fees)'}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Save'}</Button>
      </div>
    </form>
  );
}

export function ValuationDialog({ open, onClose, investment, initial, costBasisMinor }: { open: boolean; onClose: () => void; investment: Investment; initial?: InvestmentValuation; costBasisMinor: number }) {
  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit valuation' : 'Add valuation'} description={`${investment.name} · manual valuation`} size="sm" sheetOnMobile>
      {open && <ValuationForm key={initial?.id ?? 'new'} onClose={onClose} investment={investment} initial={initial} costBasisMinor={costBasisMinor} />}
    </Dialog>
  );
}
function ValuationForm({ onClose, investment, initial, costBasisMinor }: { onClose: () => void; investment: Investment; initial?: InvestmentValuation; costBasisMinor: number }) {
  const [value, setValue] = useState<number | null>(initial?.valueMinor ?? (costBasisMinor > 0 ? costBasisMinor : null));
  const [date, setDate] = useState(initial?.date ?? today());
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (value == null || value < 0) { setError('Enter the current value.'); return; }
    setBusy(true);
    try {
      const v: InvestmentValuation = initial ? { ...initial, valueMinor: value, date, note: note || undefined } : (stamp({ investmentId: investment.id, date, valueMinor: value, source: 'manual' as const, note: note || undefined }) as InvestmentValuation);
      await saveValuation(v);
      toast.success('Valuation saved', `${formatMoney(value, investment.currency)} on ${date}`);
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      <MoneyInput label="Current value" currency={investment.currency} value={value} onChange={setValue} error={error} autoFocus help="From a statement, a quote or your own estimate. Wealth Compass never fetches market prices." />
      <Input label="Valuation date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <Input label="Source / note" hint="optional" placeholder="e.g. Provider statement, jeweller quote" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex justify-end gap-2 pt-1"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Save valuation'}</Button></div>
    </form>
  );
}
