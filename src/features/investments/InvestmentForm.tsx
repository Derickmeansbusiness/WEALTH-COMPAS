import { useState } from 'react';
import { z } from 'zod';
import { Button, Input, Select, Textarea, InlineAlert } from '@/components/ui';
import { saveInvestment, stamp } from '@/db/repo';
import type { Investment, InvestmentCategory, RiskLevel } from '@/db/types';
import { CURRENCIES, currencyName } from '@/lib/money';
import { today } from '@/lib/dates';
import { toast } from '@/store/toast';
import { CATEGORY_LABELS, MATURING_CATEGORIES, RISK_LABELS } from './content';

const schema = z.object({
  name: z.string().trim().min(1, 'Give the investment a name.').max(120),
  category: z.string().min(1),
  currency: z.string().regex(/^[A-Z]{3}$/),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the purchase date.'),
  maturityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  expectedAnnualReturn: z.number().min(-100).max(1000).nullable(),
});

export function InvestmentForm({ defaultCurrency, initial, onSaved, onCancel }: { defaultCurrency: string; initial?: Investment; onSaved: (inv: Investment, created: boolean) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<InvestmentCategory>(initial?.category ?? 'etf');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? today());
  const [maturityDate, setMaturityDate] = useState(initial?.maturityDate ?? '');
  const [expected, setExpected] = useState(initial?.expectedAnnualReturn == null ? '' : String(initial.expectedAnnualReturn));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [thesis, setThesis] = useState(initial?.journal.thesis ?? '');
  const [horizon, setHorizon] = useState(initial?.journal.horizon ?? '');
  const [risk, setRisk] = useState<RiskLevel | ''>(initial?.journal.riskLevel ?? '');
  const [reviewDate, setReviewDate] = useState(initial?.journal.reviewDate ?? '');
  const [lessons, setLessons] = useState(initial?.journal.lessons ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const maturing = MATURING_CATEGORIES.includes(category);

  const submit = async () => {
    setErrors({});
    const expectedNum = expected.trim() === '' ? null : Number(expected);
    const parsed = schema.safeParse({ name, category, currency, purchaseDate, maturityDate: maturityDate || null, expectedAnnualReturn: Number.isFinite(expectedNum as number) || expectedNum === null ? expectedNum : NaN });
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] = i.message;
      if (e.expectedAnnualReturn) e.expectedAnnualReturn = 'Enter a percentage, e.g. 5.';
      setErrors(e); return;
    }
    if (maturityDate && maturityDate < purchaseDate) { setErrors({ maturityDate: 'Maturity must be after the purchase date.' }); return; }
    setBusy(true);
    try {
      const inv: Investment = initial
        ? { ...initial, name: name.trim(), category, purchaseDate, maturityDate: maturityDate || null, expectedAnnualReturn: expectedNum, notes: notes || undefined, journal: { thesis: thesis || undefined, horizon: horizon || undefined, riskLevel: risk || undefined, reviewDate: reviewDate || null, lessons: lessons || undefined } }
        : (stamp({ name: name.trim(), category, currency, purchaseDate, maturityDate: maturityDate || null, expectedAnnualReturn: expectedNum, notes: notes || undefined, journal: { thesis: thesis || undefined, horizon: horizon || undefined, riskLevel: risk || undefined, reviewDate: reviewDate || null, lessons: lessons || undefined }, archived: false, attachmentIds: [] }) as Investment);
      await saveInvestment(inv);
      toast.success(initial ? 'Investment updated' : 'Investment added', inv.name);
      onSaved(inv, !initial);
    } catch (e) {
      setErrors({ form: e instanceof Error ? e.message : 'Could not save.' });
    } finally { setBusy(false); }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
      <Input label="Investment name" placeholder="e.g. Global index fund, 10 g gold bar, Bank fixed deposit" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus={!initial} />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Asset category" value={category} onChange={(e) => setCategory(e.target.value as InvestmentCategory)}>
          {(Object.keys(CATEGORY_LABELS) as InvestmentCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </Select>
        <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial} help={initial ? 'Currency is fixed once records exist.' : undefined}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {currencyName(c.code)}</option>)}
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Purchase date" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} error={errors.purchaseDate} />
        <Input label="Maturity date" hint={maturing ? 'recommended' : 'optional'} type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} error={errors.maturityDate} />
      </div>
      <Input label="Expected annual return" hint="your assumption, optional" inputMode="decimal" placeholder="e.g. 5" suffix="%" value={expected} onChange={(e) => setExpected(e.target.value)} error={errors.expectedAnnualReturn} help="Used only for planning. It is your assumption, not a forecast or a promise." />
      <Textarea label="Notes" hint="optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <fieldset className="space-y-3 rounded-2xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Investment journal</legend>
        <Textarea label="Why I invested" hint="optional" placeholder="What convinced you? What would make you sell?" value={thesis} onChange={(e) => setThesis(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Expected horizon" hint="optional" placeholder="e.g. 10+ years" value={horizon} onChange={(e) => setHorizon(e.target.value)} />
          <Select label="Risk level" value={risk} onChange={(e) => setRisk(e.target.value as RiskLevel | '')}>
            <option value="">Not set</option>
            {(Object.keys(RISK_LABELS) as RiskLevel[]).map((r) => <option key={r} value={r}>{RISK_LABELS[r]}</option>)}
          </Select>
        </div>
        <Input label="Next review date" hint="optional" type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} />
        <Textarea label="Lessons learned" hint="optional" value={lessons} onChange={(e) => setLessons(e.target.value)} />
      </fieldset>
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Add investment'}</Button>
      </div>
    </form>
  );
}
