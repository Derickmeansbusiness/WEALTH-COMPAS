import { db as defaultDb, type WealthCompassDB } from './schema';
import type { Account, BaseRecord, Category, GoalContribution, Profile, Transaction, ID, SavingsGoal, Liability, Investment, InvestmentValuation, ManualAsset, Project, Budget, RecurringRule, Reminder, CurrencyRate, FinancialSnapshot } from './types';
import { SEED_CATEGORIES } from './categories';
import { newId } from '@/lib/id';
import { nowISO, today } from '@/lib/dates';
import { validateTransaction } from '@/domain/ledger';
import { dedupeHash } from '@/domain/importer';
import { appConfig } from '@/config/app.config';

export class ValidationError extends Error {
  constructor(public errors: string[]) { super(errors.join(' ')); this.name = 'ValidationError'; }
}

export function stamp<T extends object>(rec: T): T & BaseRecord {
  const ts = nowISO();
  const r = rec as T & Partial<BaseRecord>;
  return { ...rec, id: r.id ?? newId(), createdAt: r.createdAt ?? ts, updatedAt: ts, syncStatus: 'local' } as T & BaseRecord;
}

type SyncTable = 'accounts' | 'categories' | 'transactions' | 'budgets' | 'goals' | 'goalContributions' | 'investments' | 'investmentValuations' | 'assets' | 'liabilities' | 'projects' | 'recurringRules' | 'reminders' | 'currencyRates' | 'snapshots' | 'scenarios';

async function enqueue(db: WealthCompassDB, table: SyncTable, recordId: ID, op: 'upsert' | 'delete', payload: unknown) {
  const cloud = await db.syncMeta.get('cloudEnabled');
  if (cloud?.value !== '1') return;
  await db.syncQueue.add({ table, recordId, op, payload, queuedAt: nowISO(), attempts: 0 });
}

export async function upsert<T extends BaseRecord>(table: SyncTable, record: T, db = defaultDb): Promise<T> {
  const rec = { ...record, updatedAt: nowISO(), syncStatus: 'local' as const };
  await db.transaction('rw', [db.table(table), db.syncQueue, db.syncMeta], async () => {
    await db.table(table).put(rec);
    await enqueue(db, table, rec.id, 'upsert', rec);
  });
  return rec;
}
export async function remove(table: SyncTable, id: ID, db = defaultDb): Promise<void> {
  await db.transaction('rw', [db.table(table), db.syncQueue, db.syncMeta], async () => {
    await db.table(table).delete(id);
    await enqueue(db, table, id, 'delete', { id, deletedAt: nowISO() });
  });
}

export async function ensureSeeded(db = defaultDb): Promise<void> {
  await db.transaction('rw', [db.categories, db.profile], async () => {
    const count = await db.categories.count();
    if (count === 0) {
      const ts = nowISO();
      await db.categories.bulkPut(SEED_CATEGORIES.map((c, i) => ({ ...c, id: newId(), custom: false, archived: false, sortOrder: i, createdAt: ts, updatedAt: ts, syncStatus: 'local' as const })));
    }
    const p = await db.profile.get('me');
    if (!p) await db.profile.put(defaultProfile());
  });
}

export function defaultProfile(): Profile {
  const ts = nowISO();
  return {
    id: 'me', name: '', locale: appConfig.localization.defaultLocale, currency: appConfig.localization.defaultCurrency, profileType: 'salaried', priorities: [],
    monthlyIncomeMinor: null, onboardingComplete: false, createdAt: ts, updatedAt: ts, cloudUserId: null, emergencyMonths: 3,
    notifications: { bills: true, budget: true, savings: true, debt: true, review: true, goals: true },
  };
}
export async function updateProfile(patch: Partial<Profile>, db = defaultDb): Promise<Profile> {
  const cur = (await db.profile.get('me')) ?? defaultProfile();
  const next = { ...cur, ...patch, updatedAt: nowISO() };
  await db.profile.put(next);
  return next;
}

export async function createAccount(input: Omit<Account, keyof BaseRecord | 'sortOrder' | 'archived'> & Partial<Pick<Account, 'archived' | 'sortOrder'>>, db = defaultDb): Promise<Account> {
  const count = await db.accounts.count();
  const acc = stamp({ archived: false, sortOrder: count, ...input }) as Account;
  return upsert('accounts', acc, db);
}

export async function createCategory(input: Pick<Category, 'name' | 'kind' | 'icon' | 'color' | 'essential'>, db = defaultDb): Promise<Category> {
  const count = await db.categories.count();
  const cat = stamp({ ...input, key: `custom_${newId().slice(0, 8)}`, custom: true, archived: false, sortOrder: count }) as Category;
  return upsert('categories', cat, db);
}

export type TransactionInput = Omit<Transaction, keyof BaseRecord | 'attachmentIds' | 'tags' | 'status'> & Partial<Pick<Transaction, 'attachmentIds' | 'tags' | 'status' | 'id' | 'createdAt'>>;

export async function saveTransaction(input: TransactionInput, db = defaultDb): Promise<Transaction> {
  const accounts = await db.accounts.toArray();
  const tx = stamp({ tags: [], attachmentIds: [], status: 'cleared', ...input }) as Transaction;
  tx.dedupeHash = dedupeHash(tx.accountId ?? '', tx.date, tx.amountMinor, ['income', 'investment_income', 'investment_sell'].includes(tx.type) ? 'in' : 'out', tx.description ?? tx.merchant ?? '');
  const errors = validateTransaction(tx, accounts);
  if (errors.length) throw new ValidationError(errors);
  return upsert('transactions', tx, db);
}
export async function deleteTransaction(id: ID, db = defaultDb): Promise<void> {
  const tx = await db.transactions.get(id);
  await db.transaction('rw', [db.transactions, db.goalContributions, db.attachments, db.syncQueue, db.syncMeta], async () => {
    await remove('transactions', id, db);
    // keep goal contributions consistent with their linked transfer
    const linked = await db.goalContributions.where('transactionId').equals(id).toArray();
    for (const c of linked) await remove('goalContributions', c.id, db);
    if (tx?.attachmentIds?.length) await db.attachments.bulkDelete(tx.attachmentIds);
  });
}

/** Record a goal contribution; optionally also move the cash as a transfer between accounts (never double counted: the goal is an earmark inside the destination account). */
export async function addGoalContribution(input: { goal: SavingsGoal; amountMinor: number; date: string; note?: string; fromAccountId?: ID | null }, db = defaultDb): Promise<GoalContribution> {
  let transactionId: ID | null = null;
  if (input.fromAccountId && input.goal.accountId && input.fromAccountId !== input.goal.accountId) {
    const from = await db.accounts.get(input.fromAccountId);
    const to = await db.accounts.get(input.goal.accountId);
    if (from && to) {
      const tx = await saveTransaction({
        type: 'transfer', amountMinor: Math.abs(input.amountMinor), currency: from.currency, accountId: from.id, toAccountId: to.id,
        toAmountMinor: from.currency === to.currency ? null : Math.abs(input.amountMinor), date: input.date, description: `Savings: ${input.goal.name}`, goalId: input.goal.id,
      }, db);
      transactionId = tx.id;
    }
  }
  const c = stamp({ goalId: input.goal.id, amountMinor: input.amountMinor, date: input.date, note: input.note, transactionId }) as GoalContribution;
  await upsert('goalContributions', c, db);
  return c;
}

export const saveGoal = (g: SavingsGoal, db = defaultDb) => upsert('goals', g, db);
export const saveLiability = (l: Liability, db = defaultDb) => upsert('liabilities', l, db);
export const saveInvestment = (i: Investment, db = defaultDb) => upsert('investments', i, db);
export const saveValuation = (v: InvestmentValuation, db = defaultDb) => upsert('investmentValuations', v, db);
export const saveAsset = (a: ManualAsset, db = defaultDb) => upsert('assets', a, db);
export const saveProject = (p: Project, db = defaultDb) => upsert('projects', p, db);
export const saveBudget = (b: Budget, db = defaultDb) => upsert('budgets', b, db);
export const saveRecurringRule = (r: RecurringRule, db = defaultDb) => upsert('recurringRules', r, db);
export const saveReminder = (r: Reminder, db = defaultDb) => upsert('reminders', r, db);
export const saveRate = (r: CurrencyRate, db = defaultDb) => upsert('currencyRates', r, db);
export const saveSnapshot = (s: FinancialSnapshot, db = defaultDb) => upsert('snapshots', s, db);

export async function recordSnapshotIfDue(snapshot: Omit<FinancialSnapshot, keyof BaseRecord | 'date'>, db = defaultDb): Promise<void> {
  const date = today();
  const existing = await db.snapshots.where('date').equals(date).first();
  if (existing) {
    if (existing.netWorthMinor !== snapshot.netWorthMinor) await upsert('snapshots', { ...existing, ...snapshot }, db);
    return;
  }
  await upsert('snapshots', stamp({ ...snapshot, date }) as FinancialSnapshot, db);
}
