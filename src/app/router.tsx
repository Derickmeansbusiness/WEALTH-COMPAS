import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Outlet } from 'react-router';
import { AppShell } from './layout/AppShell';
import { useProfile } from '@/db/hooks';
import { getDataMode } from '@/db/schema';

const Landing = lazy(() => import('@/features/onboarding/Landing'));
const Onboarding = lazy(() => import('@/features/onboarding/Onboarding'));
const Dashboard = lazy(() => import('@/features/dashboard/Dashboard'));
const Income = lazy(() => import('@/features/transactions/IncomePage'));
const Expenses = lazy(() => import('@/features/transactions/ExpensesPage'));
const Budget = lazy(() => import('@/features/budget/BudgetPage'));
const Goals = lazy(() => import('@/features/goals/GoalsPage'));
const Investments = lazy(() => import('@/features/investments/InvestmentsPage'));
const InvestmentDetail = lazy(() => import('@/features/investments/InvestmentDetail'));
const NetWorth = lazy(() => import('@/features/networth/NetWorthPage'));
const Debts = lazy(() => import('@/features/debts/DebtsPage'));
const Projects = lazy(() => import('@/features/projects/ProjectsPage'));
const Calculators = lazy(() => import('@/features/calculators/CalculatorsPage'));
const Reports = lazy(() => import('@/features/reports/ReportsPage'));
const Academy = lazy(() => import('@/features/academy/AcademyPage'));
const Challenge = lazy(() => import('@/features/challenge/ChallengePage'));
const Assistant = lazy(() => import('@/features/assistant/AssistantPage'));
const Settings = lazy(() => import('@/features/settings/SettingsPage'));

function RequireOnboarded() {
  const profile = useProfile();
  if (profile === undefined) return null;
  if (!profile.onboardingComplete && getDataMode() !== 'demo') return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/welcome" element={<Landing />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route element={<RequireOnboarded />}>
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="income" element={<Income />} />
            <Route path="expenses" element={<Expenses />} />
            <Route path="budget" element={<Budget />} />
            <Route path="goals" element={<Goals />} />
            <Route path="investments" element={<Investments />} />
            <Route path="investments/:id" element={<InvestmentDetail />} />
            <Route path="networth" element={<NetWorth />} />
            <Route path="debts" element={<Debts />} />
            <Route path="projects" element={<Projects />} />
            <Route path="calculators" element={<Calculators />} />
            <Route path="reports" element={<Reports />} />
            <Route path="academy" element={<Academy />} />
            <Route path="challenge" element={<Challenge />} />
            <Route path="assistant" element={<Assistant />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
