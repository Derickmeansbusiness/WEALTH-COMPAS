import Dexie, { type EntityTable } from 'dexie';
import type {
  Account, Attachment, Budget, Category, ChallengeProgress, CurrencyRate, DataMode, FinancialSnapshot, GoalContribution,
  ImportBatch, Investment, InvestmentValuation, LearningProgress, Liability, ManualAsset, Profile, Project, RecurringRule,
  Reminder, SavedScenario, SavingsGoal, SyncMeta, SyncQueueItem, Transaction,
} from './types';

export class WealthCompassDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<SavingsGoal, 'id'>;
  goalContributions!: EntityTable<GoalContribution, 'id'>;
  investments!: EntityTable<Investment, 'id'>;
  investmentValuations!: EntityTable<InvestmentValuation, 'id'>;
  assets!: EntityTable<ManualAsset, 'id'>;
  liabilities!: EntityTable<Liability, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  recurringRules!: EntityTable<RecurringRule, 'id'>;
  reminders!: EntityTable<Reminder, 'id'>;
  currencyRates!: EntityTable<CurrencyRate, 'id'>;
  learningProgress!: EntityTable<LearningProgress, 'moduleId'>;
  challengeProgress!: EntityTable<ChallengeProgress, 'day'>;
  snapshots!: EntityTable<FinancialSnapshot, 'id'>;
  scenarios!: EntityTable<SavedScenario, 'id'>;
  importBatches!: EntityTable<ImportBatch, 'id'>;
  attachments!: EntityTable<Attachment, 'id'>;
  syncMeta!: EntityTable<SyncMeta, 'key'>;
  syncQueue!: EntityTable<SyncQueueItem, 'id'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      profile: 'id',
      accounts: 'id, type, currency, archived, sortOrder, syncStatus',
      categories: 'id, key, kind, archived, syncStatus',
      transactions: 'id, type, date, accountId, toAccountId, categoryId, projectId, goalId, liabilityId, investmentId, recurringRuleId, status, dedupeHash, importBatchId, syncStatus, [type+date], [accountId+date], [categoryId+date]',
      budgets: 'id, active, syncStatus',
      goals: 'id, type, priority, accountId, syncStatus',
      goalContributions: 'id, goalId, date, transactionId, syncStatus',
      investments: 'id, category, archived, maturityDate, syncStatus',
      investmentValuations: 'id, investmentId, date, [investmentId+date], syncStatus',
      assets: 'id, type, syncStatus',
      liabilities: 'id, type, nextDueDate, syncStatus',
      projects: 'id, status, category, syncStatus',
      recurringRules: 'id, nextDate, active, isSubscription, syncStatus',
      reminders: 'id, type, dueDate, done, linkedId, syncStatus',
      currencyRates: 'id, [base+quote], date, syncStatus',
      learningProgress: 'moduleId',
      challengeProgress: 'day',
      snapshots: 'id, date, syncStatus',
      scenarios: 'id, calculator, syncStatus',
      importBatches: 'id, syncStatus',
      attachments: 'id',
      syncMeta: 'key',
      syncQueue: '++id, table, recordId, queuedAt',
    });
  }
}

const MODE_KEY = 'wc:mode';
export const LIVE_DB_NAME = 'wealth-compass';
export const DEMO_DB_NAME = 'wealth-compass-demo';

export function getDataMode(): DataMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'live';
  } catch {
    return 'live';
  }
}
export function setDataMode(mode: DataMode) {
  try {
    if (mode === 'demo') localStorage.setItem(MODE_KEY, 'demo');
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* ignore */
  }
}

/** The active database. Demo mode uses a completely separate IndexedDB database so sample data can never mix with real records. */
export const db: WealthCompassDB = new WealthCompassDB(getDataMode() === 'demo' ? DEMO_DB_NAME : LIVE_DB_NAME);

export function createTestDb(name = `test-${Math.random().toString(36).slice(2)}`) {
  return new WealthCompassDB(name);
}
