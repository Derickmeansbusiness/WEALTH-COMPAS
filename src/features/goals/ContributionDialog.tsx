import { useState } from 'react';
import { Button, Dialog, Input, Select, MoneyInput, SegmentedControl, InlineAlert } from '@/components/ui';
import type { SavingsGoal, Account } from '@/db/types';
import { addGoalContribution } from '@/db/repo';
import { today } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

export function ContributionDialog({ open, onClose, goal, accounts, suggestedMinor, onSaved }: { open: boolean; onClose: () => void; goal: SavingsGoal; accounts: Account[]; suggestedMinor?: number | null; onSaved?: (amountMinor: number) => void }) {
  const [direction, setDirection] = useState<'add' | 'withdraw'>('add');
  const [amount, setAmount] = useState<number | null>(suggestedMinor && suggestedMinor > 0 ? suggestedMinor : null);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const linked = accounts.find((a) => a.id === goal.accountId);
  const sources = accounts.filter((a) => !a.archived && a.id !== goal.accountId);

  const submit = async () => {
    if (!amount || amount <= 0) { setError('Enter an amount greater than zero.'); return; }
    setBusy(true); setError('');
    try {
      const signed = direction === 'add' ? amount : -amount;
      await addGoalContribution({ goal, amountMinor: signed, date, note: note.trim() || undefined, fromAccountId: direction === 'add' && fromAccountId ? fromAccountId : null });
      onSaved?.(signed); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={direction === 'add' ? `Add to ${goal.name}` : `Withdraw from ${goal.name}`} size="sm"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{direction === 'add' ? 'Add contribution' : 'Record withdrawal'}</Button></>}>
      <div className="space-y-4">
        <SegmentedControl label="Direction" value={direction} onChange={setDirection} options={[{ value: 'add', label: 'Contribute' }, { value: 'withdraw', label: 'Withdraw' }]} className="w-full [&>button]:flex-1" />
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <MoneyInput label="Amount" currency={goal.currency} value={amount} onChange={setAmount} autoFocus help={suggestedMinor && suggestedMinor > 0 ? `Suggested: ${formatMoney(suggestedMinor, goal.currency)} to stay on track.` : undefined} />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        {direction === 'add' && linked && sources.length > 0 && (
          <Select label="Move money from" hint="optional" value={fromAccountId} onChange={(e) => setFromAccountId(e.target.value)} help={fromAccountId ? `Records a transfer into ${linked.name} and earmarks it for this goal. Not counted as spending.` : 'Choose an account to also record the transfer; leave empty if the money is already in the linked account.'}>
            <option value="">Already in {linked.name}</option>
            {sources.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </Select>
        )}
        {direction === 'withdraw' && <p className="text-xs text-fg-muted">A withdrawal lowers the amount earmarked for this goal. It does not move cash between accounts; record a transfer or expense separately if money actually left the account.</p>}
        <Input label="Note" hint="optional" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Payday savings" />
      </div>
    </Dialog>
  );
}
