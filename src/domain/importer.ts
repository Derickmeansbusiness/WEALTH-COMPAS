import type { Account, Category, Transaction } from '@/db/types';
import { parseCSV } from '@/lib/csv';
import { parseMoney, type Minor } from '@/lib/money';
import { fnv1a } from '@/lib/hash';
import { newId, } from '@/lib/id';
import { nowISO } from '@/lib/dates';

export interface ColumnMapping { date: number; amount: number; description?: number; category?: number; type?: number; merchant?: number; debit?: number; credit?: number }
export interface ParsedRow { date: string; amountMinor: Minor; direction: 'in' | 'out'; description: string; merchant: string; categoryName: string; raw: string[] }

const DATE_FORMATS: ((s: string) => string | null)[] = [
  (s) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null),
  (s) => { const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : null; }, // DD/MM/YYYY
  (s) => { const m = s.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/); return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : null; },
  (s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); },
];
export function parseDateLoose(s: string): string | null {
  const t = s.trim();
  for (const f of DATE_FORMATS) { const r = f(t); if (r && /^\d{4}-\d{2}-\d{2}$/.test(r)) return r; }
  return null;
}

export function guessMapping(header: string[]): ColumnMapping {
  const h = header.map((x) => x.toLowerCase().trim());
  const find = (...names: string[]) => h.findIndex((c) => names.some((n) => c === n || c.includes(n)));
  const date = find('date', 'posted', 'time');
  const amount = find('amount', 'value', 'sum', 'montant');
  const debit = find('debit', 'withdrawal', 'out', 'débit');
  const credit = find('credit', 'deposit', 'in', 'crédit');
  const description = find('description', 'details', 'narrative', 'memo', 'note', 'libellé');
  const category = find('category', 'catégorie');
  const type = find('type', 'kind');
  const merchant = find('merchant', 'payee', 'recipient', 'vendor');
  return {
    date: date >= 0 ? date : 0,
    amount: amount >= 0 ? amount : debit >= 0 || credit >= 0 ? -1 : 1,
    debit: debit >= 0 ? debit : undefined,
    credit: credit >= 0 ? credit : undefined,
    description: description >= 0 ? description : undefined,
    category: category >= 0 ? category : undefined,
    type: type >= 0 ? type : undefined,
    merchant: merchant >= 0 ? merchant : undefined,
  };
}

export function parseRows(text: string, mapping: ColumnMapping, currency: string, hasHeader = true): { rows: ParsedRow[]; errors: string[] } {
  const all = parseCSV(text);
  const data = hasHeader ? all.slice(1) : all;
  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  data.forEach((r, idx) => {
    const date = parseDateLoose(r[mapping.date] ?? '');
    if (!date) { errors.push(`Row ${idx + 1}: unreadable date "${r[mapping.date] ?? ''}".`); return; }
    let amountMinor: Minor | null = null;
    let direction: 'in' | 'out' = 'out';
    if (mapping.amount >= 0) {
      amountMinor = parseMoney(r[mapping.amount] ?? '', currency);
      if (amountMinor == null) { errors.push(`Row ${idx + 1}: unreadable amount.`); return; }
      const typeCell = mapping.type != null ? (r[mapping.type] ?? '').toLowerCase() : '';
      if (amountMinor < 0) { direction = 'out'; amountMinor = -amountMinor; }
      else if (/credit|income|deposit|in\b/.test(typeCell)) direction = 'in';
      else if (/debit|expense|withdraw|out\b/.test(typeCell)) direction = 'out';
      else direction = 'in'; // positive, unlabelled → treat as inflow; user can flip in review
    } else {
      const d = mapping.debit != null ? parseMoney(r[mapping.debit] ?? '', currency) : null;
      const c = mapping.credit != null ? parseMoney(r[mapping.credit] ?? '', currency) : null;
      if (d && d !== 0) { amountMinor = Math.abs(d); direction = 'out'; }
      else if (c && c !== 0) { amountMinor = Math.abs(c); direction = 'in'; }
      else { errors.push(`Row ${idx + 1}: no debit or credit amount.`); return; }
    }
    if (amountMinor === 0) return;
    rows.push({
      date,
      amountMinor,
      direction,
      description: mapping.description != null ? (r[mapping.description] ?? '').trim() : '',
      merchant: mapping.merchant != null ? (r[mapping.merchant] ?? '').trim() : '',
      categoryName: mapping.category != null ? (r[mapping.category] ?? '').trim() : '',
      raw: r,
    });
  });
  return { rows, errors };
}

export function dedupeHash(accountId: string, date: string, amountMinor: Minor, direction: 'in' | 'out', description: string): string {
  return fnv1a(`${accountId}|${date}|${amountMinor}|${direction}|${description.toLowerCase().replace(/\s+/g, ' ').trim()}`);
}

/** Very small keyword classifier for category suggestions. */
export function suggestCategory(text: string, categories: Category[], kind: 'income' | 'expense'): Category | undefined {
  const t = text.toLowerCase();
  const rules: [RegExp, string][] = [
    [/rent|accommodation|landlord|lease|housing/, 'housing'],
    [/carrefour|lulu|spinneys|grocer|supermarket|market|food|restaurant|cafe|coffee|talabat|deliveroo|noon food|zomato/, 'food'],
    [/uber|careem|taxi|metro|bus|petrol|fuel|adnoc|enoc|salik|parking|rta|nol/, 'transport'],
    [/dewa|addc|sewa|etisalat|du\b|e&|electric|water|internet|wifi|mobile bill|phone/, 'utilities'],
    [/pharmacy|clinic|hospital|doctor|medical|dental/, 'healthcare'],
    [/school|tuition|course|udemy|coursera|university|books?/, 'education'],
    [/remit|western union|al ansari|lulu exchange|transfer home|wise|moneygram/, 'remittances'],
    [/family|parents|mum|mom|dad|brother|sister/, 'family_support'],
    [/insurance|takaful/, 'insurance'],
    [/netflix|spotify|youtube|prime|subscription|apple\.com|icloud|google one|osn|shahid/, 'subscriptions'],
    [/cinema|vox|reel|concert|game|entertain|hobby/, 'entertainment'],
    [/amazon|noon|shein|zara|h&m|mall|shop|store|ikea/, 'shopping'],
    [/zakat|sadaqah|donation|charity|church|mosque|tithe/, 'charity'],
    [/interest|late fee|bank charge|finance charge/, 'debt_interest'],
    [/salary|payroll|wages|wps/, 'salary'],
    [/dividend/, 'dividends'],
    [/rental income|tenant/, 'rental'],
    [/bonus/, 'bonus'],
    [/commission/, 'commission'],
    [/freelance|invoice|client|upwork|fiverr/, 'freelance'],
    [/gift/, 'gifts'],
  ];
  for (const [re, key] of rules) {
    if (re.test(t)) {
      const c = categories.find((c) => c.key === key && c.kind === kind && !c.archived);
      if (c) return c;
    }
  }
  return undefined;
}

export function rowsToTransactions(rows: ParsedRow[], account: Account, categories: Category[], existingHashes: Set<string>, batchId: string): { transactions: Transaction[]; duplicates: ParsedRow[] } {
  const transactions: Transaction[] = [];
  const duplicates: ParsedRow[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const desc = r.description || r.merchant;
    const hash = dedupeHash(account.id, r.date, r.amountMinor, r.direction, desc);
    if (existingHashes.has(hash) || seen.has(hash)) { duplicates.push(r); continue; }
    seen.add(hash);
    const kind = r.direction === 'in' ? 'income' : 'expense';
    const byName = r.categoryName ? categories.find((c) => c.kind === kind && c.name.toLowerCase() === r.categoryName.toLowerCase()) : undefined;
    const cat = byName ?? suggestCategory(`${desc} ${r.categoryName}`, categories, kind) ?? categories.find((c) => c.kind === kind && (c.key === 'other_expense' || c.key === 'other_income'));
    const ts = nowISO();
    transactions.push({
      id: newId(),
      type: kind,
      amountMinor: r.amountMinor,
      currency: account.currency,
      accountId: account.id,
      categoryId: cat?.id ?? null,
      date: r.date,
      merchant: r.merchant || undefined,
      description: r.description || undefined,
      tags: ['imported'],
      attachmentIds: [],
      status: 'cleared',
      importBatchId: batchId,
      dedupeHash: hash,
      createdAt: ts,
      updatedAt: ts,
      syncStatus: 'local',
    });
  }
  return { transactions, duplicates };
}
