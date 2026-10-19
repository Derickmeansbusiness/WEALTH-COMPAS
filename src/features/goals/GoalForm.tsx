import { useState } from 'react';
import { z } from 'zod';
import { Check } from 'lucide-react';
import { Button, Dialog, Input, Select, Textarea, MoneyInput, Icon, ICON_NAMES, Label, InlineAlert } from '@/components/ui';
import type { SavingsGoal, GoalType, ContributionFrequency, Account } from '@/db/types';
import { saveGoal, stamp } from '@/db/repo';
import { formatMoney } from '@/lib/money';
import { daysBetween, fromISODate } from '@/lib/dates';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import { GOAL_PRESETS, GOAL_COLORS, FREQUENCY_LABEL, FREQUENCY_DAYS, presetFor } from './presets';

const schema = z.object({
  name: z.string().trim().min(1, 'Give the goal a name.').max(80),
  targetMinor: z.number().int().positive('Enter a target greater than zero.'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  priority: z.number().int().min(1).max(99),
});

export function GoalForm({ open, onClose, initial, currency, accounts, nextPriority, onSaved, preset }: {
  open: boolean; onClose: () => void; initial?: SavingsGoal; currency: string; accounts: Account[]; nextPriority: number; onSaved?: (g: SavingsGoal) => void;
  preset?: { type: GoalType; targetMinor?: number; name?: string };
}) {
  const startType = initial?.type ?? preset?.type ?? 'emergency';
  const p0 = presetFor(startType);
  const [type, setType] = useState<GoalType>(startType);
  const [name, setName] = useState(initial?.name ?? preset?.name ?? p0.name);
  const [target, setTarget] = useState<number | null>(initial?.targetMinor ?? preset?.targetMinor ?? null);
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '');
  const [frequency, setFrequency] = useState<ContributionFrequency>(initial?.frequency ?? 'monthly');
  const [accountId, setAccountId] = useState(initial?.accountId ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? p0.icon);
  const [color, setColor] = useState(initial?.color ?? p0.color);
  const [priority, setPriority] = useState(initial?.priority ?? nextPriority);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [nameTouched, setNameTouched] = useState(!!initial);

  const pickType = (t: GoalType) => {
    const p = presetFor(t);
    setType(t); setIcon(p.icon); setColor(p.color);
    if (!nameTouched) setName(p.name);
  };

  // Live suggestion: amount per period needed to hit the target by the date
  let suggestion: string | null = null;
  if (target && targetDate) {
    const days = daysBetween(fromISODate(targetDate), new Date());
    if (days > 0) {
      const periods = Math.max(1, Math.ceil(days / FREQUENCY_DAYS[frequency]));
      suggestion = `About ${formatMoney(Math.ceil(target / periods), currency)} ${FREQUENCY_LABEL[frequency].toLowerCase()} for ${periods} ${frequency === 'monthly' ? 'months' : 'contributions'}.`;
    } else suggestion = 'The target date is in the past. Pick a future date to see a suggestion.';
  }

  const submit = async () => {
    const parsed = schema.safeParse({ name, targetMinor: target ?? 0, targetDate: targetDate || null, priority });
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] = i.message;
      setErrors(e); return;
    }
    setBusy(true);
    try {
      const g = stamp({
        ...(initial ?? {}), name: parsed.data.name, type, targetMinor: parsed.data.targetMinor, currency: initial?.currency ?? currency, targetDate: parsed.data.targetDate, frequency,
        accountId: accountId || null, icon, color, priority: parsed.data.priority, notes: notes.trim() || undefined, completedAt: initial?.completedAt ?? null,
      }) as SavingsGoal;
      await saveGoal(g);
      toast.success(initial ? 'Goal updated' : 'Goal created', g.name);
      onSaved?.(g); onClose();
    } catch (e) { setErrors({ form: e instanceof Error ? e.message : 'Could not save.' }); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit goal' : 'New savings goal'} description="Name what you are saving for. Named money is harder to spend." size="lg"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{initial ? 'Save changes' : 'Create goal'}</Button></>}>
      <div className="space-y-5">
        {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
        <div>
          <Label>What are you saving for?</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Goal type">
            {GOAL_PRESETS.map((p) => (
              <button key={p.type} type="button" role="radio" aria-checked={type === p.type} onClick={() => pickType(p.type)} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors', type === p.type ? 'border-emerald bg-emerald-50 dark:bg-emerald/15' : 'border-border hover:border-border-strong')}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${p.color}1a`, color: p.color }}><Icon name={p.icon} className="h-4 w-4" /></span>
                <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span></span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-fg-muted">{presetFor(type).hint}</p>
        </div>
        <Input label="Goal name" value={name} onChange={(e) => { setName(e.target.value); setNameTouched(true); }} error={errors.name} />
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Target amount" currency={initial?.currency ?? currency} value={target} onChange={setTarget} error={errors.targetMinor} />
          <Input label="Target date" hint="optional" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} error={errors.targetDate} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Contribution frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as ContributionFrequency)}>
            {(Object.keys(FREQUENCY_LABEL) as ContributionFrequency[]).map((f) => <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>)}
          </Select>
          <Input label="Priority" hint="1 = highest" type="number" min={1} max={99} value={priority} onChange={(e) => setPriority(Number(e.target.value) || 1)} error={errors.priority} />
        </div>
        {suggestion && <InlineAlert tone="success">{suggestion}</InlineAlert>}
        <Select label="Linked account" hint="optional" value={accountId} onChange={(e) => setAccountId(e.target.value)} help="Goal money is earmarked inside this account; it is not added to your net worth twice.">
          <option value="">No linked account</option>
          {accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Icon</Label>
            <div className="scrollbar-none flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-border p-2" role="radiogroup" aria-label="Icon">
              {ICON_NAMES.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={icon === n} aria-label={n} onClick={() => setIcon(n)} className={cn('flex h-9 w-9 items-center justify-center rounded-lg transition-colors', icon === n ? 'bg-emerald text-white' : 'text-fg-muted hover:bg-muted')}><Icon name={n} className="h-4 w-4" /></button>
              ))}
            </div>
          </div>
          <div>
            <Label>Colour</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
              {GOAL_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)} className="flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-elev transition-transform hover:scale-110" style={{ background: c, boxShadow: color === c ? `0 0 0 2px var(--bg-elev), 0 0 0 4px ${c}` : undefined }}>
                  {color === c && <Check className="h-4 w-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Textarea label="Notes" hint="optional" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why this goal matters to you" />
      </div>
    </Dialog>
  );
}
