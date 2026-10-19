import type { Minor } from '@/lib/money';

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;
export type CurrencyCode = string;
export type SyncStatus = 'local' | 'pending' | 'synced';

export interface BaseRecord {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  deletedAt?: ISODateTime | null;
  syncStatus: SyncStatus;
}

export type Locale = 'en' | 'fr';
export type ProfileType = 'salaried' | 'variable' | 'freelancer' | 'business' | 'student' | 'investor' | 'other';
export type Priority =
  | 'control_spending' | 'save_regularly' | 'pay_debt' | 'emergency_fund' | 'start_investing' | 'buy_property'
  | 'start_business' | 'fund_education' | 'retirement' | 'support_family' | 'other';
export type DataMode = 'live' | 'demo';

export interface Profile {
  id: 'me';
  name: string;
  locale: Locale;
  currency: CurrencyCode;
  profileType: ProfileType;
  priorities: Priority[];
  monthlyIncomeMinor?: Minor | null;
  onboardingComplete: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  cloudUserId?: string | null;
  essentialCategoryIds?: ID[];
  emergencyMonths?: number;
  notifications: {
    bills: boolean;
    budget: boolean;
    savings: boolean;
    debt: boolean;
    review: boolean;
    goals: boolean;
  };
}

export type AccountType = 'cash' | 'bank' | 'savings' | 'mobile_wallet' | 'credit_card' | 'other';
export interface Account extends BaseRecord {
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalanceMinor: Minor;
  openingDate: ISODate;
  includeInNetWorth: boolean;
  isLiquid: boolean;
  color?: string;
  archived: boolean;
  sortOrder: number;
}

export type CategoryKind = 'income' | 'expense';
export interface Category extends BaseRecord {
  key: string; // stable key for defaults, used for i18n
  name: string;
  kind: CategoryKind;
  icon: string; // lucide icon name
  color: string;
  essential: boolean; // counted as essential living cost (emergency fund, budgets)
  custom: boolean;
  sortOrder: number;
  archived: boolean;
}

export type TransactionType =
  | 'income' | 'expense' | 'transfer' | 'investment_buy' | 'investment_sell' | 'investment_income' | 'debt_payment' | 'adjustment';
export type TransactionStatus = 'cleared' | 'expected';

export interface TransactionSplit { categoryId: ID; amountMinor: Minor; note?: string }
export interface FxInfo {
  /** Reporting currency at time of recording */
  baseCurrency: CurrencyCode;
  /** 1 unit of transaction currency = rate units of baseCurrency */
  rate: number;
  baseAmountMinor: Minor;
  source: 'manual' | 'stored_rate';
}
export interface RemittanceInfo {
  destinationCurrency: CurrencyCode;
  destinationAmountMinor: Minor;
  feeMinor: Minor;
  recipient: string;
  country?: string;
  purpose?: 'family_support' | 'own_account' | 'other';
}

export interface Transaction extends BaseRecord {
  type: TransactionType;
  /** Always positive. Direction is implied by `type`. */
  amountMinor: Minor;
  currency: CurrencyCode;
  /** Source account for outflows / destination account for inflows. Optional for off-ledger investment records. */
  accountId?: ID | null;
  /** Transfers: destination account */
  toAccountId?: ID | null;
  /** Transfers across currencies: amount arriving in the destination account currency */
  toAmountMinor?: Minor | null;
  categoryId?: ID | null;
  date: ISODate;
  merchant?: string;
  description?: string;
  tags: string[];
  projectId?: ID | null;
  goalId?: ID | null;
  recurringRuleId?: ID | null;
  splits?: TransactionSplit[] | null;
  fx?: FxInfo | null;
  remittance?: RemittanceInfo | null;
  // Debt payments
  liabilityId?: ID | null;
  principalMinor?: Minor | null;
  interestMinor?: Minor | null;
  feeMinor?: Minor | null;
  // Investments
  investmentId?: ID | null;
  quantity?: number | null;
  attachmentIds: ID[];
  status: TransactionStatus;
  importBatchId?: ID | null;
  dedupeHash?: string;
}

export type BudgetMethod = 'fifty_thirty_twenty' | 'zero_based' | 'envelope' | 'custom';
export type BudgetPeriod = 'monthly' | 'weekly' | 'payday';
export type BudgetGroup = 'needs' | 'wants' | 'savings';
export interface BudgetAllocation {
  categoryId: ID;
  amountMinor: Minor;
  rollover: boolean;
  group?: BudgetGroup;
}
export interface Budget extends BaseRecord {
  name: string;
  method: BudgetMethod;
  period: BudgetPeriod;
  paydayDay?: number | null;
  currency: CurrencyCode;
  incomeBasisMinor: Minor;
  /** For 50/30/20-style methods: configurable percentages */
  percentages?: { needs: number; wants: number; savings: number } | null;
  allocations: BudgetAllocation[];
  active: boolean;
  startDate: ISODate;
  alertThreshold: number; // 0..1, e.g. 0.8
}

export type GoalType =
  | 'emergency' | 'education' | 'property' | 'business' | 'wedding' | 'vacation' | 'vehicle' | 'retirement' | 'investment' | 'relocation' | 'custom';
export type ContributionFrequency = 'weekly' | 'biweekly' | 'monthly';
export interface SavingsGoal extends BaseRecord {
  name: string;
  type: GoalType;
  targetMinor: Minor;
  currency: CurrencyCode;
  targetDate?: ISODate | null;
  frequency: ContributionFrequency;
  accountId?: ID | null;
  icon: string;
  color: string;
  priority: number; // 1 = highest
  completedAt?: ISODateTime | null;
  notes?: string;
}
export interface GoalContribution extends BaseRecord {
  goalId: ID;
  amountMinor: Minor; // negative = withdrawal
  date: ISODate;
  transactionId?: ID | null;
  note?: string;
}

export type InvestmentCategory =
  | 'stock' | 'etf' | 'mutual_fund' | 'bond' | 'fixed_deposit' | 'treasury_bill' | 'real_estate' | 'business_equity' | 'gold' | 'precious_metal' | 'digital_asset' | 'other';
export type RiskLevel = 'low' | 'medium' | 'high';
export interface Investment extends BaseRecord {
  name: string;
  category: InvestmentCategory;
  currency: CurrencyCode;
  purchaseDate: ISODate;
  maturityDate?: ISODate | null;
  expectedAnnualReturn?: number | null; // percent, user assumption for FDs/bonds
  notes?: string;
  journal: {
    thesis?: string;
    horizon?: string;
    riskLevel?: RiskLevel;
    reviewDate?: ISODate | null;
    lessons?: string;
  };
  archived: boolean;
  attachmentIds: ID[];
}
export interface InvestmentValuation extends BaseRecord {
  investmentId: ID;
  date: ISODate;
  valueMinor: Minor;
  source: 'manual';
  note?: string;
}

export type AssetType = 'property' | 'vehicle' | 'business' | 'jewellery' | 'equipment' | 'other';
export interface ManualAsset extends BaseRecord {
  name: string;
  type: AssetType;
  currency: CurrencyCode;
  valueMinor: Minor;
  isLiquid: boolean;
  valuationDate: ISODate;
  history: { date: ISODate; valueMinor: Minor }[];
  notes?: string;
}

export type LiabilityType = 'personal_loan' | 'credit_card' | 'mortgage' | 'business_loan' | 'family_debt' | 'car_loan' | 'other';
export type PaymentFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly';
export interface Liability extends BaseRecord {
  name: string;
  type: LiabilityType;
  creditor: string;
  currency: CurrencyCode;
  openingBalanceMinor: Minor;
  openingDate: ISODate;
  interestRateAnnual: number; // percent APR
  minimumPaymentMinor: Minor;
  frequency: PaymentFrequency;
  dueDay?: number | null; // day of month
  nextDueDate?: ISODate | null;
  targetPayoffDate?: ISODate | null;
  notes?: string;
  closedAt?: ISODateTime | null;
}

export type ProjectCategory = 'business' | 'property' | 'education' | 'agriculture' | 'relocation' | 'personal' | 'other';
export interface ProjectMilestone { id: ID; title: string; dueDate?: ISODate | null; done: boolean; }
export interface Project extends BaseRecord {
  name: string;
  description?: string;
  category: ProjectCategory;
  currency: CurrencyCode;
  plannedBudgetMinor: Minor;
  fundingSecuredMinor: Minor; // funds committed from outside the ledger (e.g. a grant, family contribution)
  startDate: ISODate;
  targetDate?: ISODate | null;
  milestones: ProjectMilestone[];
  expectedRevenueMinor?: Minor | null;
  status: 'planning' | 'active' | 'paused' | 'completed';
  notes?: string;
  attachmentIds: ID[];
}

export type RecurrenceFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly';
export interface RecurringRule extends BaseRecord {
  name: string;
  template: Omit<Transaction, keyof BaseRecord | 'date' | 'recurringRuleId' | 'attachmentIds' | 'dedupeHash' | 'importBatchId'>;
  frequency: RecurrenceFrequency;
  interval: number;
  nextDate: ISODate;
  endDate?: ISODate | null;
  lastGeneratedDate?: ISODate | null;
  autoPost: boolean;
  active: boolean;
  isSubscription: boolean;
}

export type ReminderType = 'bill' | 'budget' | 'savings' | 'debt' | 'review' | 'goal';
export interface Reminder extends BaseRecord {
  type: ReminderType;
  title: string;
  dueDate: ISODate;
  amountMinor?: Minor | null;
  currency?: CurrencyCode | null;
  linkedType?: 'liability' | 'goal' | 'recurring' | 'budget' | null;
  linkedId?: ID | null;
  done: boolean;
  recurrence?: RecurrenceFrequency | null;
}

export interface CurrencyRate extends BaseRecord {
  base: CurrencyCode; // 1 base =
  quote: CurrencyCode; // rate quote
  rate: number;
  date: ISODate;
  source: 'manual';
}

export interface LearningProgress {
  moduleId: string;
  completedAt?: ISODateTime | null;
  quizScore?: number | null;
  quizTotal?: number | null;
  updatedAt: ISODateTime;
}
export interface ChallengeProgress {
  day: number; // 1..30
  completedAt: ISODateTime;
}
export interface FinancialSnapshot extends BaseRecord {
  date: ISODate;
  currency: CurrencyCode;
  cashMinor: Minor;
  investmentsMinor: Minor;
  otherAssetsMinor: Minor;
  liabilitiesMinor: Minor;
  netWorthMinor: Minor;
  unconvertedCount: number;
}
export interface SavedScenario extends BaseRecord {
  calculator: string;
  name: string;
  inputs: Record<string, number | string | boolean>;
}
export interface ImportBatch extends BaseRecord {
  fileName: string;
  accountId: ID;
  imported: number;
  duplicatesSkipped: number;
}
export interface Attachment {
  id: ID;
  name: string;
  mime: string;
  size: number;
  blob: Blob;
  createdAt: ISODateTime;
}
export interface SyncMeta {
  key: string;
  value: string;
}
export interface SyncQueueItem {
  id?: number;
  table: string;
  recordId: ID;
  op: 'upsert' | 'delete';
  payload: unknown;
  queuedAt: ISODateTime;
  attempts: number;
  lastError?: string | null;
}
