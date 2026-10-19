import { useEffect, useId, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Save, Trash2, FolderOpen, Columns3, Info } from 'lucide-react';
import { Button, Dialog, Input, Checkbox, ConfirmDialog, Slider } from '@/components/ui';
import { db } from '@/db/schema';
import { upsert, remove, stamp } from '@/db/repo';
import type { SavedScenario } from '@/db/types';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import type { CalcDef, Inputs } from './defs';

/** Slider and numeric input kept in sync; works in major units (floats). */
export function NumberField({ label, value, onChange, min, max, step = 1, format, suffix, help, className }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string; suffix?: string; help?: string; className?: string }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cn('rounded-2xl border border-border p-3', className)}>
      <div className="mb-2 flex items-end justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <div className="relative w-36">
          <input id={id} type="number" inputMode="decimal" min={min} step={step} value={text} onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.max(min, v)); }} className={cn('h-9 w-full rounded-lg border border-border-strong bg-elev px-2.5 text-right text-sm tnum focus:border-emerald focus:outline-none focus:ring-2 focus:ring-emerald/25', suffix && 'pr-8')} />
          {suffix && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-fg-muted">{suffix}</span>}
        </div>
      </div>
      <Slider label="" value={Math.min(max, Math.max(min, value))} min={min} max={max} step={step} onChange={onChange} format={format ?? ((v) => `${v}${suffix ?? ''}`)} id={`${id}-slider`} />
      {help && <p className="mt-1 text-xs text-fg-muted">{help}</p>}
    </div>
  );
}

export function Outputs({ rows, highlight }: { rows: { label: string; value: ReactNode; sub?: string }[]; highlight?: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {rows.map((r, i) => (
        <div key={r.label} className={cn('rounded-2xl p-3', i === highlight ? 'emerald-gradient text-white' : 'card')}>
          <p className={cn('text-[11px] font-medium uppercase tracking-wide', i === highlight ? 'text-white/70' : 'text-fg-muted')}>{r.label}</p>
          <p className="font-display text-lg font-bold tnum sm:text-xl">{r.value}</p>
          {r.sub && <p className={cn('text-[11px]', i === highlight ? 'text-white/70' : 'text-fg-muted')}>{r.sub}</p>}
        </div>
      ))}
    </div>
  );
}

export function Assumptions({ items }: { items: string[] }) {
  return (
    <div className="rounded-2xl border border-border bg-muted/40 p-4 text-xs text-fg-muted">
      <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-fg"><Info className="h-4 w-4 text-emerald" />Assumptions and limits</p>
      <ul className="list-disc space-y-1 pl-4">
        <li>These figures are hypothetical. Assumed returns are not promises; real results will differ, and can be negative.</li>
        {items.map((s) => <li key={s}>{s}</li>)}
      </ul>
    </div>
  );
}

export function useScenarios(calculator: string) {
  return useLiveQuery(() => db.scenarios.where('calculator').equals(calculator).toArray(), [calculator]) ?? [];
}

/** Save / load / compare saved scenarios for one calculator. */
export function ScenarioBar({ calc, inputs, onLoad, currency }: { calc: CalcDef; inputs: Inputs; onLoad: (i: Inputs) => void; currency: string }) {
  const scenarios = useScenarios(calc.id);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState('');
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [del, setDel] = useState<SavedScenario | null>(null);

  const save = async () => {
    if (!name.trim()) return;
    await upsert('scenarios', stamp({ calculator: calc.id, name: name.trim(), inputs }) as SavedScenario);
    toast.success('Scenario saved', name.trim());
    setName(''); setSaveOpen(false);
  };
  const selected = scenarios.filter((s) => compare.includes(s.id));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setSaveOpen(true)}><Save className="h-4 w-4" />Save scenario</Button>
        {selected.length >= 2 && <Button size="sm" onClick={() => setCompareOpen(true)}><Columns3 className="h-4 w-4" />Compare {selected.length}</Button>}
        {scenarios.length > 0 && <span className="text-xs text-fg-muted">{scenarios.length} saved · tick 2–3 to compare</span>}
      </div>
      {scenarios.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {scenarios.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2">
              <Checkbox checked={compare.includes(s.id)} onChange={(v) => setCompare(v ? [...compare, s.id].slice(-3) : compare.filter((x) => x !== s.id))} label={<span className="text-sm font-medium">{s.name}</span>} />
              <span className="ml-auto hidden text-xs text-fg-muted sm:inline">{calc.summary(s.inputs, currency).slice(-1)[0]?.label}: {calc.summary(s.inputs, currency).slice(-1)[0]?.value}</span>
              <Button variant="ghost" size="sm" onClick={() => { onLoad(s.inputs); toast.info('Scenario loaded', s.name); }}><FolderOpen className="h-4 w-4" />Load</Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${s.name}`} onClick={() => setDel(s)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} title="Save this scenario" size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button><Button onClick={save} disabled={!name.trim()}>Save</Button></>}>
        <form onSubmit={(e) => { e.preventDefault(); void save(); }}><Input label="Name" placeholder="e.g. 7% return, AED 500/month" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></form>
      </Dialog>
      <Dialog open={compareOpen} onClose={() => setCompareOpen(false)} title={`Compare: ${calc.title}`} size="lg">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wide text-fg-muted"><th className="py-2 pr-3">Output</th>{selected.map((s) => <th key={s.id} className="py-2 pr-3">{s.name}</th>)}</tr></thead>
            <tbody>
              {(selected[0] ? calc.summary(selected[0].inputs, currency) : []).map((row, i) => (
                <tr key={row.label} className="border-t border-border"><td className="py-2 pr-3 font-medium">{row.label}</td>{selected.map((s) => <td key={s.id} className="py-2 pr-3 tnum">{calc.summary(s.inputs, currency)[i]?.value}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={async () => { if (del) await remove('scenarios', del.id); }} title={`Delete "${del?.name}"?`} />
    </div>
  );
}
