import { useState } from 'react';
import { z } from 'zod';
import { Button, Input, Select, Textarea, MoneyInput, InlineAlert } from '@/components/ui';
import { CURRENCIES, currencyName } from '@/lib/money';
import { saveProject, stamp } from '@/db/repo';
import type { Project, ProjectCategory } from '@/db/types';
import { today } from '@/lib/dates';
import { toast } from '@/store/toast';

export const PROJECT_CATEGORIES: { value: ProjectCategory; label: string }[] = [
  { value: 'business', label: 'Business' }, { value: 'property', label: 'Property' }, { value: 'education', label: 'Education' }, { value: 'agriculture', label: 'Agriculture' },
  { value: 'relocation', label: 'Relocation' }, { value: 'personal', label: 'Personal' }, { value: 'other', label: 'Other' },
];
export const PROJECT_STATUSES: { value: Project['status']; label: string }[] = [
  { value: 'planning', label: 'Planning' }, { value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }, { value: 'completed', label: 'Completed' },
];

const schema = z.object({
  name: z.string().trim().min(2, 'Give the project a name.').max(80),
  plannedBudgetMinor: z.number().int().nonnegative('Planned budget cannot be negative.'),
  fundingSecuredMinor: z.number().int().nonnegative('Funding cannot be negative.'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a start date.'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
}).refine((v) => !v.targetDate || v.targetDate >= v.startDate, { message: 'Target date must be after the start date.', path: ['targetDate'] });

export function ProjectForm({ initial, defaultCurrency, onSaved, onCancel }: { initial?: Project; defaultCurrency: string; onSaved: (p: Project) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState<ProjectCategory>(initial?.category ?? 'business');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [planned, setPlanned] = useState<number | null>(initial?.plannedBudgetMinor ?? null);
  const [funding, setFunding] = useState<number | null>(initial?.fundingSecuredMinor ?? 0);
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '');
  const [expectedRevenue, setExpectedRevenue] = useState<number | null>(initial?.expectedRevenueMinor ?? null);
  const [status, setStatus] = useState<Project['status']>(initial?.status ?? 'planning');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = schema.safeParse({ name, plannedBudgetMinor: planned ?? 0, fundingSecuredMinor: funding ?? 0, startDate, targetDate: targetDate || null });
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const issue of parsed.error.issues) e[String(issue.path[0] ?? 'form')] = issue.message;
      setErrors(e); return;
    }
    setErrors({});
    setBusy(true);
    try {
      const p = stamp({
        ...(initial ?? { milestones: [], attachmentIds: [] }),
        name: name.trim(), description: description.trim() || undefined, category, currency,
        plannedBudgetMinor: planned ?? 0, fundingSecuredMinor: funding ?? 0, startDate, targetDate: targetDate || null,
        expectedRevenueMinor: expectedRevenue, status, notes: notes.trim() || undefined,
      }) as Project;
      await saveProject(p);
      toast.success(initial ? 'Project updated' : 'Project created', p.name);
      onSaved(p);
    } catch (e) { setErrors({ form: e instanceof Error ? e.message : 'Could not save.' }); } finally { setBusy(false); }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
      <Input label="Project name" placeholder="e.g. Home catering business, Family house build" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus />
      <Textarea label="Description" hint="optional" placeholder="What is this project and what does success look like?" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as ProjectCategory)}>{PROJECT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select>
        <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {currencyName(c.code)}</option>)}</Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MoneyInput label="Planned budget" currency={currency} value={planned} onChange={setPlanned} error={errors.plannedBudgetMinor} />
        <MoneyInput label="Funding secured" currency={currency} value={funding} onChange={setFunding} error={errors.fundingSecuredMinor} help="Money already committed from outside your accounts (grant, family, partner)." />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} error={errors.startDate} />
        <Input label="Target completion" type="date" hint="optional" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} error={errors.targetDate} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MoneyInput label="Expected revenue" hint="optional" currency={currency} value={expectedRevenue} onChange={setExpectedRevenue} help="Leave empty for personal projects." />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as Project['status'])}>{PROJECT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
      </div>
      <Textarea label="Notes" hint="optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Create project'}</Button>
      </div>
    </form>
  );
}
