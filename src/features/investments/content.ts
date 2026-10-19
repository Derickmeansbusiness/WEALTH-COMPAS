import type { InvestmentCategory, RiskLevel } from '@/db/types';

export const CATEGORY_LABELS: Record<InvestmentCategory, string> = {
  stock: 'Stocks',
  etf: 'Exchange-traded funds',
  mutual_fund: 'Mutual funds',
  bond: 'Bonds',
  fixed_deposit: 'Fixed deposits',
  treasury_bill: 'Treasury bills',
  real_estate: 'Real estate',
  business_equity: 'Business equity',
  gold: 'Gold',
  precious_metal: 'Other precious metals',
  digital_asset: 'Digital assets',
  other: 'Other investments',
};
export const CATEGORY_COLORS: Record<InvestmentCategory, string> = {
  stock: '#087f63', etf: '#15a386', mutual_fund: '#0e7490', bond: '#1e3a8a', fixed_deposit: '#4338ca', treasury_bill: '#334155',
  real_estate: '#b45309', business_equity: '#7c3aed', gold: '#d9bc76', precious_metal: '#c3a45c', digital_asset: '#db2777', other: '#64748b',
};
export const MATURING_CATEGORIES: InvestmentCategory[] = ['bond', 'fixed_deposit', 'treasury_bill'];
export const RISK_LABELS: Record<RiskLevel, string> = { low: 'Low', medium: 'Medium', high: 'High' };

export const EXPLAINERS: { key: string; title: string; body: string; example: string }[] = [
  {
    key: 'inflation',
    title: 'Inflation',
    body: 'Prices rise over time, so the same money buys less each year. Savings that earn less than inflation quietly lose purchasing power even when the balance looks the same.',
    example: 'If groceries cost AED 1,000 a month today and inflation is 3% a year, the same basket costs about AED 1,344 in ten years.',
  },
  {
    key: 'diversification',
    title: 'Diversification',
    body: 'Spreading money across different types of assets means one bad result does not sink everything. It lowers the swings without needing to predict which asset will win.',
    example: 'Holding a broad index fund, some gold and a fixed deposit behaves more steadily than putting everything into a single company share.',
  },
  {
    key: 'risk',
    title: 'Risk and return',
    body: 'Higher expected returns come with bigger ups and downs and a real chance of loss. Money you need within a year or two usually belongs in low-risk places; long-horizon money can accept more movement.',
    example: 'A fixed deposit rarely surprises you. A single stock can halve in a year, and can also double. Neither outcome is guaranteed.',
  },
  {
    key: 'compounding',
    title: 'Compounding',
    body: 'Returns earn returns. The effect is small at first and large later, which is why starting early and staying invested matters more than picking the perfect moment.',
    example: 'AED 300 a month at a hypothetical 6% a year is about AED 49,000 after ten years, of which roughly AED 13,000 is growth. After twenty years the growth is larger than the contributions.',
  },
];
