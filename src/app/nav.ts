import { LayoutDashboard, ArrowDownToLine, ArrowUpFromLine, PieChart, Target, TrendingUp, Scale, CreditCard, FolderKanban, Calculator, FileBarChart2, GraduationCap, Trophy, Sparkles, Settings, type LucideIcon } from 'lucide-react';
import type { MessageKey } from '@/i18n';

export interface NavItem { to: string; key: MessageKey; icon: LucideIcon; mobilePrimary?: boolean }
export const NAV: NavItem[] = [
  { to: '/', key: 'nav.overview', icon: LayoutDashboard, mobilePrimary: true },
  { to: '/income', key: 'nav.income', icon: ArrowDownToLine },
  { to: '/expenses', key: 'nav.expenses', icon: ArrowUpFromLine, mobilePrimary: true },
  { to: '/budget', key: 'nav.budget', icon: PieChart, mobilePrimary: true },
  { to: '/goals', key: 'nav.goals', icon: Target, mobilePrimary: true },
  { to: '/investments', key: 'nav.investments', icon: TrendingUp },
  { to: '/networth', key: 'nav.networth', icon: Scale },
  { to: '/debts', key: 'nav.debts', icon: CreditCard },
  { to: '/projects', key: 'nav.projects', icon: FolderKanban },
  { to: '/calculators', key: 'nav.calculators', icon: Calculator },
  { to: '/reports', key: 'nav.reports', icon: FileBarChart2 },
  { to: '/academy', key: 'nav.academy', icon: GraduationCap },
  { to: '/challenge', key: 'nav.challenge', icon: Trophy },
  { to: '/assistant', key: 'nav.assistant', icon: Sparkles },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];
