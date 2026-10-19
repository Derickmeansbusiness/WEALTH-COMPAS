import { useState } from 'react';
import { Button, Input, Select, MoneyInput, Switch } from '@/components/ui';
import { CURRENCIES, currencyName } from '@/lib/money';
import { createAccount, upsert } from '@/db/repo';
import type { Account, AccountType } from '@/db/types';
import { today } from '@/lib/dates';
import { toast } from '@/store/toast';

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'bank', label: 'Bank account' }, { value: 'cash', label: 'Cash' }, { value: 'savings', label: 'Savings account' }, { value: 'mobile_wallet', label: 'Mobile wallet' }, { value: 'credit_card', label: 'Credit card' }, { value: 'other', label: 'Other' },
];

export function AccountForm({ defaultCurrency, initial, onSaved, onCancel }: { defaultCurrency: string; initial?: Account; onSaved: (a: Account) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<AccountType>(initial?.type ?? 'bank');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [opening, setOpening] = useState<number | null>(initial?.openingBalanceMinor ?? 0);
  const [includeNW, setIncludeNW] = useState(initial?.includeInNetWorth ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!name.trim()) { setError('Give the account a name.'); return; }
    setBusy(true);
    try {
      const isLiquid = type !== 'credit_card';
      const a = initial
        ? await upsert('accounts', { ...initial, name: name.trim(), type, currency, openingBalanceMinor: opening ?? 0, includeInNetWorth: includeNW, isLiquid })
        : await createAccount({ name: name.trim(), type, currency, openingBalanceMinor: opening ?? 0, openingDate: today(), includeInNetWorth: includeNW, isLiquid });
      toast.success(initial ? 'Account updated' : 'Account added', `${a.name} · ${a.currency}`);
      onSaved(a);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Input label="Account name" placeholder="e.g. Main bank, Wallet, Savings" value={name} onChange={(e) => setName(e.target.value)} error={error} autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Type" value={type} onChange={(e) => setType(e.target.value as AccountType)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>
        <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {currencyName(c.code)}</option>)}
        </Select>
      </div>
      <MoneyInput label={type === 'credit_card' ? 'Current balance owed (enter as negative)' : 'Current balance'} currency={currency} value={opening} onChange={setOpening} allowNegative help="This becomes the opening balance; every transaction you add moves it from here." />
      <Switch checked={includeNW} onChange={setIncludeNW} label="Include in net worth" description="Turn off for accounts you hold for someone else." />
      <div className="flex justify-end gap-2 pt-1">{onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}<Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Add account'}</Button></div>
    </form>
  );
}
