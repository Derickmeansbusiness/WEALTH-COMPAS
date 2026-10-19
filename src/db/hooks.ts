import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './schema';
import type { Profile } from './types';

const EMPTY: never[] = [];

export function useProfile(): Profile | undefined {
  return useLiveQuery(() => db.profile.get('me'), []);
}

/** Everything the dashboard and modules need, kept live. Personal-finance data volumes are small enough to hold in memory. */
export function useLedger() {
  const accounts = useLiveQuery(() => db.accounts.orderBy('sortOrder').toArray(), []) ?? EMPTY;
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? EMPTY;
  const transactions = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), []) ?? EMPTY;
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? EMPTY;
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? EMPTY;
  const contributions = useLiveQuery(() => db.goalContributions.toArray(), []) ?? EMPTY;
  const investments = useLiveQuery(() => db.investments.toArray(), []) ?? EMPTY;
  const valuations = useLiveQuery(() => db.investmentValuations.toArray(), []) ?? EMPTY;
  const assets = useLiveQuery(() => db.assets.toArray(), []) ?? EMPTY;
  const liabilities = useLiveQuery(() => db.liabilities.toArray(), []) ?? EMPTY;
  const projects = useLiveQuery(() => db.projects.toArray(), []) ?? EMPTY;
  const recurringRules = useLiveQuery(() => db.recurringRules.toArray(), []) ?? EMPTY;
  const reminders = useLiveQuery(() => db.reminders.toArray(), []) ?? EMPTY;
  const rates = useLiveQuery(() => db.currencyRates.toArray(), []) ?? EMPTY;
  const snapshots = useLiveQuery(() => db.snapshots.orderBy('date').toArray(), []) ?? EMPTY;
  const loading = useLiveQuery(async () => { await db.profile.get('me'); return false; }, [], true);
  return { accounts, categories, transactions, budgets, goals, contributions, investments, valuations, assets, liabilities, projects, recurringRules, reminders, rates, snapshots, loading };
}
export type Ledger = ReturnType<typeof useLedger>;
