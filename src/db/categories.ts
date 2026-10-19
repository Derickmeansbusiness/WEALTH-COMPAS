import type { Category } from './types';

type Seed = Omit<Category, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus' | 'custom' | 'archived' | 'sortOrder'>;

export const DEFAULT_EXPENSE_CATEGORIES: Seed[] = [
  { key: 'housing', name: 'Housing', kind: 'expense', icon: 'Home', color: '#1e3a8a', essential: true },
  { key: 'food', name: 'Food & Groceries', kind: 'expense', icon: 'ShoppingBasket', color: '#087f63', essential: true },
  { key: 'transport', name: 'Transportation', kind: 'expense', icon: 'Bus', color: '#0e7490', essential: true },
  { key: 'utilities', name: 'Utilities', kind: 'expense', icon: 'Plug', color: '#4338ca', essential: true },
  { key: 'healthcare', name: 'Healthcare', kind: 'expense', icon: 'HeartPulse', color: '#be123c', essential: true },
  { key: 'education', name: 'Education', kind: 'expense', icon: 'GraduationCap', color: '#7c3aed', essential: false },
  { key: 'family_support', name: 'Family Support', kind: 'expense', icon: 'Users', color: '#b45309', essential: true },
  { key: 'remittances', name: 'Remittances', kind: 'expense', icon: 'Send', color: '#c2410c', essential: true },
  { key: 'insurance', name: 'Insurance', kind: 'expense', icon: 'ShieldCheck', color: '#334155', essential: true },
  { key: 'entertainment', name: 'Entertainment', kind: 'expense', icon: 'Clapperboard', color: '#db2777', essential: false },
  { key: 'shopping', name: 'Shopping', kind: 'expense', icon: 'ShoppingBag', color: '#9333ea', essential: false },
  { key: 'subscriptions', name: 'Subscriptions', kind: 'expense', icon: 'Repeat', color: '#0891b2', essential: false },
  { key: 'charity', name: 'Charitable Giving', kind: 'expense', icon: 'HandHeart', color: '#15803d', essential: false },
  { key: 'business', name: 'Business', kind: 'expense', icon: 'Briefcase', color: '#0f766e', essential: false },
  { key: 'debt_interest', name: 'Debt Interest & Fees', kind: 'expense', icon: 'Percent', color: '#991b1b', essential: true },
  { key: 'other_expense', name: 'Other', kind: 'expense', icon: 'CircleEllipsis', color: '#64748b', essential: false },
];

export const DEFAULT_INCOME_CATEGORIES: Seed[] = [
  { key: 'salary', name: 'Salary', kind: 'income', icon: 'Wallet', color: '#087f63', essential: false },
  { key: 'business_income', name: 'Business Income', kind: 'income', icon: 'Store', color: '#0f766e', essential: false },
  { key: 'freelance', name: 'Freelance Income', kind: 'income', icon: 'Laptop', color: '#0e7490', essential: false },
  { key: 'commission', name: 'Commissions', kind: 'income', icon: 'BadgePercent', color: '#4338ca', essential: false },
  { key: 'bonus', name: 'Bonuses', kind: 'income', icon: 'Gift', color: '#b45309', essential: false },
  { key: 'dividends', name: 'Investment Dividends', kind: 'income', icon: 'TrendingUp', color: '#15803d', essential: false },
  { key: 'rental', name: 'Rental Income', kind: 'income', icon: 'Building2', color: '#1e3a8a', essential: false },
  { key: 'interest', name: 'Interest', kind: 'income', icon: 'Landmark', color: '#334155', essential: false },
  { key: 'gifts', name: 'Gifts', kind: 'income', icon: 'PartyPopper', color: '#db2777', essential: false },
  { key: 'other_income', name: 'Other Income', kind: 'income', icon: 'CircleEllipsis', color: '#64748b', essential: false },
];

export const CATEGORY_KEYS = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((c) => c.key);
export const SEED_CATEGORIES = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];
