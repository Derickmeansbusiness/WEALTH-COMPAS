import { useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import { Button, Card, CardHeader, Select, Checkbox, Money, InlineAlert, EmptyState, Badge } from '@/components/ui';
import { db } from '@/db/schema';
import { stamp } from '@/db/repo';
import type { Account, Category, Transaction, ImportBatch } from '@/db/types';
import { parseCSV } from '@/lib/csv';
import { guessMapping, parseRows, rowsToTransactions, type ColumnMapping, type ParsedRow } from '@/domain/importer';
import { formatDate } from '@/lib/dates';
import { toast } from '@/store/toast';

type Step = 'upload' | 'map' | 'review' | 'done';
const FIELDS: { key: keyof ColumnMapping; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Date', required: true }, { key: 'amount', label: 'Amount (signed)' }, { key: 'debit', label: 'Debit / money out' }, { key: 'credit', label: 'Credit / money in' }, { key: 'description', label: 'Description' }, { key: 'merchant', label: 'Merchant' }, { key: 'category', label: 'Category' }, { key: 'type', label: 'Type (debit/credit)' },
];

export function ImportTab({ accounts, categories, transactions, locale }: { accounts: Account[]; categories: Category[]; transactions: Transaction[]; locale: string }) {
  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState('');
  const [text, setText] = useState('');
  const [header, setHeader] = useState<string[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<ColumnMapping>({ date: 0, amount: 1 });
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<{ imported: number; duplicates: number; duplicateRows: ParsedRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const account = accounts.find((a) => a.id === accountId);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    const all = parseCSV(t);
    if (all.length === 0) { toast.error('The file is empty or could not be read.'); return; }
    setFileName(f.name); setText(t); setHeader(all[0] ?? []); setMapping(guessMapping(all[0] ?? [])); setStep('map'); setResult(null); setExcluded(new Set());
  };
  const preview = () => {
    if (!account) { toast.error('Choose the account these transactions belong to.'); return; }
    const r = parseRows(text, mapping, account.currency, hasHeader);
    setRows(r.rows); setErrors(r.errors); setStep('review');
  };
  const existingHashes = useMemo(() => new Set(transactions.map((t) => t.dedupeHash).filter((h): h is string => !!h)), [transactions]);
  const planned = useMemo(() => {
    if (!account) return null;
    const keep = rows.filter((_, i) => !excluded.has(i));
    return rowsToTransactions(keep, account, categories, existingHashes, 'preview');
  }, [rows, excluded, account, categories, existingHashes]);
  const catName = (id?: string | null) => categories.find((c) => c.id === id)?.name ?? '—';

  const commit = async () => {
    if (!account || !planned) return;
    setBusy(true);
    try {
      const batch = stamp({ fileName, accountId: account.id, imported: planned.transactions.length, duplicatesSkipped: planned.duplicates.length }) as ImportBatch;
      const txs = planned.transactions.map((t) => ({ ...t, importBatchId: batch.id }));
      await db.transaction('rw', [db.transactions, db.importBatches], async () => {
        await db.transactions.bulkAdd(txs);
        await db.importBatches.add(batch);
      });
      setResult({ imported: txs.length, duplicates: planned.duplicates.length, duplicateRows: planned.duplicates });
      toast.success(`${txs.length} transactions imported`, planned.duplicates.length ? `${planned.duplicates.length} duplicates skipped` : undefined);
      setStep('done');
    } catch (e) { toast.error('Import failed', e instanceof Error ? e.message : undefined); } finally { setBusy(false); }
  };
  const setField = (key: keyof ColumnMapping, v: string) => setMapping((m) => ({ ...m, [key]: v === '' ? (key === 'amount' ? -1 : undefined) : Number(v) }));
  const colOptions = header.map((h, i) => <option key={i} value={i}>{hasHeader ? h || `Column ${i + 1}` : `Column ${i + 1}`}</option>);

  if (accounts.length === 0) return <EmptyState title="Add an account first" body="Imported transactions need an account to belong to." />;

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Import steps">{(['upload', 'map', 'review', 'done'] as Step[]).map((s, i) => <li key={s} className={`rounded-full px-3 py-1 font-medium ${step === s ? 'bg-emerald text-white' : 'bg-muted text-fg-muted'}`}>{i + 1}. {{ upload: 'Choose file', map: 'Map columns', review: 'Review', done: 'Done' }[s]}</li>)}</ol>

      {step === 'upload' && (
        <Card>
          <CardHeader title="Import a CSV statement" subtitle="Exports from banks, wallets or spreadsheets" icon={<FileSpreadsheet className="h-4.5 w-4.5" />} />
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong px-6 py-10 text-center text-sm text-fg-muted hover:bg-muted">
            <Upload className="h-6 w-6" /><span>Tap to choose a .csv file</span><span className="text-xs">Needs at least a date and an amount column. Nothing leaves your device.</span>
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </Card>
      )}

      {step === 'map' && (
        <Card>
          <CardHeader title={`Map columns — ${fileName}`} subtitle="We guessed from the header; adjust if needed" />
          <div className="mb-3"><Checkbox checked={hasHeader} onChange={setHasHeader} label="First row is a header" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Import into account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</Select>
            {FIELDS.map((f) => <Select key={f.key} label={f.label} hint={f.required ? 'required' : 'optional'} value={mapping[f.key] == null || mapping[f.key]! < 0 ? '' : String(mapping[f.key])} onChange={(e) => setField(f.key, e.target.value)}><option value="">— not present —</option>{colOptions}</Select>)}
          </div>
          <p className="mt-2 text-xs text-fg-muted">Use a signed Amount column, or separate Debit and Credit columns. Amounts are read in {account?.currency ?? 'the account currency'}.</p>
          <div className="mt-4 flex justify-between"><Button variant="outline" onClick={() => setStep('upload')}>Back</Button><Button onClick={preview} disabled={mapping.amount < 0 && mapping.debit == null && mapping.credit == null}>Preview</Button></div>
        </Card>
      )}

      {step === 'review' && planned && (
        <div className="space-y-4">
          {errors.length > 0 && <InlineAlert tone="warning" title={`${errors.length} row${errors.length === 1 ? '' : 's'} could not be read`}><ul className="list-disc pl-4">{errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}{errors.length > 5 && <li>…and {errors.length - 5} more</li>}</ul></InlineAlert>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><p className="text-xs uppercase tracking-wide text-fg-muted">Ready to import</p><p className="font-display text-xl font-bold tnum">{planned.transactions.length}</p></Card>
            <Card><p className="text-xs uppercase tracking-wide text-fg-muted">Duplicates (skipped)</p><p className="font-display text-xl font-bold tnum">{planned.duplicates.length}</p><p className="text-xs text-fg-muted">Same account, date, amount and description already recorded</p></Card>
            <Card><p className="text-xs uppercase tracking-wide text-fg-muted">Excluded by you</p><p className="font-display text-xl font-bold tnum">{excluded.size}</p></Card>
          </div>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-fg-muted"><th className="px-3 py-2">Include</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Direction</th><th className="px-3 py-2">Category</th><th className="px-3 py-2 text-right">Amount</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const desc = r.description || r.merchant;
                  const isDup = planned.duplicates.includes(r);
                  const tx = planned.transactions.find((t) => t.date === r.date && t.amountMinor === r.amountMinor && (t.description ?? t.merchant ?? '') === (r.description || r.merchant || ''));
                  return (
                    <tr key={i} className={`border-b border-border last:border-0 ${excluded.has(i) || isDup ? 'opacity-50' : ''}`}>
                      <td className="px-3 py-2"><input type="checkbox" aria-label={`Include row ${i + 1}`} checked={!excluded.has(i)} disabled={isDup} onChange={(e) => setExcluded((s) => { const n = new Set(s); if (e.target.checked) n.delete(i); else n.add(i); return n; })} className="accent-emerald" /></td>
                      <td className="whitespace-nowrap px-3 py-2">{formatDate(r.date, locale)}</td>
                      <td className="max-w-[260px] truncate px-3 py-2">{desc}{isDup && <Badge tone="warning" className="ml-2">duplicate</Badge>}</td>
                      <td className="px-3 py-2"><button type="button" className="rounded-full border border-border px-2 py-0.5 text-xs font-medium hover:bg-muted" onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, direction: x.direction === 'in' ? 'out' : 'in' } : x)))}>{r.direction === 'in' ? 'Money in' : 'Money out'} ⇄</button></td>
                      <td className="px-3 py-2 text-xs text-fg-muted">{tx ? catName(tx.categoryId) : isDup ? '—' : '—'}</td>
                      <td className={`px-3 py-2 text-right tnum ${r.direction === 'in' ? 'text-emerald' : ''}`}><Money minor={r.amountMinor} currency={account?.currency ?? 'AED'} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <div className="flex justify-between"><Button variant="outline" onClick={() => setStep('map')}>Back</Button><Button onClick={commit} loading={busy} disabled={planned.transactions.length === 0}>Import {planned.transactions.length} transaction{planned.transactions.length === 1 ? '' : 's'}</Button></div>
        </div>
      )}

      {step === 'done' && result && (
        <Card>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald" />
            <div className="flex-1">
              <p className="font-display text-lg font-semibold">{result.imported} transactions imported</p>
              <p className="text-sm text-fg-muted">Tagged "imported" so you can review and recategorise them in the Transactions tab.</p>
              {result.duplicates > 0 && <div className="mt-3 rounded-xl bg-muted p-3 text-sm"><p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="h-4 w-4 text-amber" />{result.duplicates} duplicates skipped</p><ul className="mt-1 max-h-40 overflow-auto text-xs text-fg-muted">{result.duplicateRows.slice(0, 20).map((r, i) => <li key={i}>{formatDate(r.date, locale)} · {r.description || r.merchant} · <Money minor={r.amountMinor} currency={account?.currency ?? 'AED'} /></li>)}</ul></div>}
              <Button className="mt-4" variant="outline" onClick={() => setStep('upload')}>Import another file</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
