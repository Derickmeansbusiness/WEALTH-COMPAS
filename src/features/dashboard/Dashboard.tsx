import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, TrendingUp, Target, PieChart, CreditCard, FolderKanban, Sparkles, ChevronRight, Info, CalendarClock, Lightbulb, AlertTriangle, PartyPopper, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, Money, ProgressRing, ProgressBar, Skeleton, EmptyState, Badge, Icon, Button } from '@/components/ui';
import { IncomeExpenseChart, CategoryDonut } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { useT } from '@/i18n';
import { useUI } from '@/store/ui';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { healthLabel } from '@/domain/health';
import { cn } from '@/lib/cn';
import { percentChange } from '@/domain/ledger';

export default function Dashboard() {
  const f = useFinance();
  const { t, locale } = useT();
  const { openQuickAdd } = useUI();
  const reduce = useReducedMotion();
  const h = new Date().getHours();
  const greeting = h < 12 ? t('dash.greetingMorning') : h < 18 ? t('dash.greetingAfternoon') : t('dash.greetingEvening');
  const name = f.profile?.name?.trim();
  const cur = f.currency;
  const nwChange = percentChange(f.netWorth.netWorthMinor, f.netWorthPrev.netWorthMinor);

  if (f.loading) return <DashboardSkeleton />;

  const catById = new Map(f.categories.map((c) => [c.id, c]));
  const donut = [...f.spendByCat].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, v]) => ({ name: catById.get(id)?.name ?? 'Uncategorised', value: v, color: catById.get(id)?.color ?? '#64748b' }));
  const recent = f.transactions.slice(0, 6);
  const item = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.4, ease: [0.16, 1, 0.3, 1] as const } });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{greeting}{name ? `, ${name}` : ''}.</h1>
        <p className="text-sm text-fg-muted sm:text-base">{t('dash.subtitle')}</p>
      </div>

      {/* Hero */}
      <motion.section {...item(0)} className="hero-gradient relative overflow-hidden rounded-3xl p-5 text-white shadow-float sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-emerald/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-gold/10 blur-3xl" />
        <div className="relative grid gap-6 sm:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">{t('dash.availableCash')}</p>
            <p className="font-display mt-1 text-4xl font-bold tracking-tight sm:text-5xl"><Money minor={f.cash.totalMinor} currency={cur} animate /></p>
            {f.cash.unconverted.length > 0 && <p className="mt-1 text-xs text-white/60">+ {f.cash.unconverted.map((u) => formatMoney(u.minor, u.currency)).join(', ')} without an exchange rate</p>}
            <p className="mt-2 text-xs text-white/60">Across {f.accounts.filter((a) => !a.archived && a.isLiquid).length} liquid account{f.accounts.length === 1 ? '' : 's'} · cash only, not investments</p>
            <div className="mt-5 grid grid-cols-3 gap-3">
              <HeroStat label={t('dash.incomeMonth')} value={<Money minor={f.curTotals.incomeMinor} currency={cur} compact />} />
              <HeroStat label={t('dash.expensesMonth')} value={<Money minor={f.curTotals.spendingMinor} currency={cur} compact />} />
              <HeroStat label={t('dash.netMovement')} value={<Money minor={f.curTotals.netMinor} currency={cur} compact showSign />} tone={f.curTotals.netMinor >= 0 ? 'up' : 'down'} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 self-end">
            <HeroStat label={t('dash.savingsRate')} value={f.savingsRate == null ? '—' : `${Math.round(f.savingsRate * 100)}%`} help={f.savingsRate == null ? 'Record income to see this' : 'Income minus spending, as a share of income'} />
            <HeroStat label={t('dash.portfolio')} value={<Money minor={f.portfolio.totalMinor} currency={cur} compact />} />
            <HeroStat label={t('dash.totalAssets')} value={<Money minor={f.netWorth.totalAssetsMinor} currency={cur} compact />} />
            <HeroStat label={t('dash.totalLiabilities')} value={<Money minor={f.netWorth.liabilitiesMinor} currency={cur} compact />} />
            <Link to="/networth" className="col-span-2 rounded-2xl border border-white/15 bg-white/10 p-3 transition-colors hover:bg-white/15">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">{t('dash.netWorth')}</p>
              <p className="font-display text-2xl font-bold tnum"><Money minor={f.netWorth.netWorthMinor} currency={cur} animate /></p>
              <p className="text-xs text-white/60">{nwChange == null ? 'Assets − liabilities' : `${nwChange >= 0 ? '▲' : '▼'} ${Math.abs(nwChange).toFixed(1)}% vs last month`}</p>
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Quick actions */}
      <motion.section {...item(1)} aria-label={t('dash.quickActions')} className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-8">
        <QuickAction icon={ArrowDownToLine} label={t('qa.addIncome')} onClick={() => openQuickAdd('income')} />
        <QuickAction icon={ArrowUpFromLine} label={t('qa.recordExpense')} onClick={() => openQuickAdd('expense')} />
        <QuickAction icon={ArrowLeftRight} label={t('qa.transfer')} onClick={() => openQuickAdd('transfer')} />
        <QuickAction icon={TrendingUp} label={t('qa.addInvestment')} to="/investments?new=1" />
        <QuickAction icon={Target} label={t('qa.setGoal')} to="/goals?new=1" />
        <QuickAction icon={PieChart} label={t('qa.createBudget')} to="/budget" />
        <QuickAction icon={CreditCard} label={t('qa.recordDebt')} to="/debts?new=1" />
        <QuickAction icon={FolderKanban} label={t('qa.startProject')} to="/projects?new=1" />
      </motion.section>

      <div className="grid gap-4 lg:grid-cols-3">
        <motion.div {...item(2)} className="lg:col-span-2">
          <Card>
            <CardHeader title={t('dash.incomeVsExpenses')} subtitle="Last 6 months · transfers and investments excluded" action={<Link to="/reports" className="text-xs font-medium text-emerald">{t('common.viewAll')}</Link>} />
            {f.series.some((p) => p.incomeMinor || p.spendingMinor) ? <IncomeExpenseChart data={f.series} currency={cur} /> : <EmptyState title="No activity yet" body="Record your first income or expense and this chart fills in." action={<Button size="sm" onClick={() => openQuickAdd('expense')}>Record an expense</Button>} />}
          </Card>
        </motion.div>
        <motion.div {...item(3)}>
          <Card className="h-full">
            <CardHeader title={t('dash.health')} subtitle="0–100, explained" action={<Link to="/reports#health" className="text-xs font-medium text-emerald">Details</Link>} />
            {f.health.available ? (
              <div className="flex items-center gap-4">
                <ProgressRing value={f.health.score / 100} size={104} tone={f.health.score >= 60 ? '#087f63' : f.health.score >= 40 ? '#b7791f' : '#c2410c'} label="Financial health score"><div className="text-center"><p className="font-display text-2xl font-bold tnum">{f.health.score}</p><p className="text-[10px] uppercase tracking-wider text-fg-muted">/100</p></div></ProgressRing>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold">{healthLabel(f.health.score)}</p>
                  <ul className="mt-1 space-y-1 text-xs text-fg-muted">
                    {f.health.dimensions.slice(0, 3).map((d) => <li key={d.key} className="flex justify-between gap-2"><span className="truncate">{d.label}</span><span className="tnum">{d.score}/{d.max}</span></li>)}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-2xl bg-muted p-4 text-sm"><Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" /><p className="text-fg-muted">{f.health.reason}</p></div>
            )}
          </Card>
        </motion.div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <motion.div {...item(4)}>
          <Card className="h-full">
            <CardHeader title={t('dash.spendingBreakdown')} subtitle={t('common.thisMonth')} action={<Link to="/expenses" className="text-xs font-medium text-emerald">{t('common.viewAll')}</Link>} />
            {donut.length ? (
              <>
                <CategoryDonut data={donut} currency={cur} height={180} inner={50} outer={76} />
                <ul className="mt-2 space-y-1.5">{donut.slice(0, 4).map((d) => <li key={d.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span><Money minor={d.value} currency={cur} /></li>)}</ul>
              </>
            ) : <EmptyState title="Nothing spent yet this month" body="Expenses appear here grouped by category." />}
          </Card>
        </motion.div>
        <motion.div {...item(5)}>
          <Card className="h-full">
            <CardHeader title={t('dash.budgetUse')} subtitle={f.budgetUtil ? `${f.budgetUtil.daysTotal - f.budgetUtil.daysElapsed} days left` : 'No active budget'} action={<Link to="/budget" className="text-xs font-medium text-emerald">{f.activeBudget ? 'Manage' : 'Create'}</Link>} />
            {f.budgetUtil ? (
              <div className="space-y-3">
                <div className="flex items-end justify-between"><p className="font-display text-2xl font-bold tnum"><Money minor={f.budgetUtil.totalSpentMinor} currency={cur} compact /></p><p className="text-xs text-fg-muted">of <Money minor={f.budgetUtil.totalAllocatedMinor} currency={cur} compact /></p></div>
                <ProgressBar value={f.budgetUtil.ratio} tone={f.budgetUtil.ratio >= 1 ? 'rose' : f.budgetUtil.ratio >= 0.8 ? 'amber' : 'emerald'} label="Budget used" />
                <ul className="space-y-2">{[...f.budgetUtil.categories].sort((a, b) => b.ratio - a.ratio).slice(0, 4).map((c) => <li key={c.categoryId}><div className="mb-1 flex justify-between text-xs"><span>{catById.get(c.categoryId)?.name}</span><span className={cn('tnum', c.status === 'over' && 'text-rose')}>{Math.round(c.ratio * 100)}%</span></div><ProgressBar value={c.ratio} tone={c.status === 'over' ? 'rose' : c.status === 'warning' ? 'amber' : 'emerald'} className="h-1.5" /></li>)}</ul>
              </div>
            ) : <EmptyState title="Plan your month" body="A budget tells your money where to go before it goes somewhere else." action={<Link to="/budget"><Button size="sm">{t('qa.createBudget')}</Button></Link>} />}
          </Card>
        </motion.div>
        <motion.div {...item(6)}>
          <Card className="h-full">
            <CardHeader title={t('dash.goals')} action={<Link to="/goals" className="text-xs font-medium text-emerald">{t('common.viewAll')}</Link>} />
            {f.goalStates.length ? (
              <ul className="space-y-3">{f.goalStates.filter((g) => !g.goal.completedAt).sort((a, b) => a.goal.priority - b.goal.priority).slice(0, 3).map(({ goal, progress }) => (
                <li key={goal.id} className="flex items-center gap-3">
                  <ProgressRing value={progress.ratio} size={48} stroke={5} tone={goal.color}><Icon name={goal.icon} className="h-4 w-4" style={{ color: goal.color }} /></ProgressRing>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{goal.name}</p><p className="text-xs text-fg-muted"><Money minor={progress.fundedMinor} currency={goal.currency} compact /> of <Money minor={goal.targetMinor} currency={goal.currency} compact /> · {Math.round(progress.ratio * 100)}%</p></div>
                </li>
              ))}</ul>
            ) : <EmptyState title="No goals yet" body="Name what you are saving for and watch it grow." action={<Link to="/goals?new=1"><Button size="sm">{t('qa.setGoal')}</Button></Link>} />}
          </Card>
        </motion.div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <motion.div {...item(7)} className="lg:col-span-2">
          <Card>
            <CardHeader title={t('dash.insights')} subtitle="Facts from your records; suggestions are marked" icon={<Sparkles className="h-4.5 w-4.5" />} action={<Link to="/assistant" className="text-xs font-medium text-emerald">Ask the assistant</Link>} />
            <ul className="space-y-2">
              {f.insights.slice(0, 5).map((i) => (
                <li key={i.id}><Link to={i.href ?? '/'} className="flex items-start gap-3 rounded-2xl border border-border p-3 transition-colors hover:bg-muted">
                  <InsightIcon kind={i.kind} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium leading-snug">{i.title}</p><p className="mt-0.5 text-xs text-fg-muted">{i.body}</p></div>
                  <Badge tone={i.kind === 'warning' ? 'danger' : i.kind === 'celebration' ? 'gold' : i.kind === 'suggestion' ? 'info' : 'neutral'} className="shrink-0">{i.kind}</Badge>
                </Link></li>
              ))}
            </ul>
          </Card>
        </motion.div>
        <motion.div {...item(8)} className="space-y-4">
          <Card>
            <CardHeader title={t('dash.investmentSnapshot')} action={<Link to="/investments" className="text-xs font-medium text-emerald">{t('common.viewAll')}</Link>} />
            {f.positions.length ? (
              <ul className="space-y-2">{f.positions.slice(0, 3).map(({ investment, position }) => <li key={investment.id} className="flex items-center justify-between text-sm"><span className="truncate">{investment.name}</span><span className="text-right"><Money minor={position.currentValueMinor} currency={investment.currency} compact className="font-medium" /><span className={cn('ml-2 text-xs tnum', position.unrealizedGainMinor >= 0 ? 'text-emerald' : 'text-rose')}>{position.simpleReturn != null ? `${position.simpleReturn >= 0 ? '+' : ''}${(position.simpleReturn * 100).toFixed(1)}%` : ''}</span></span></li>)}</ul>
            ) : <p className="text-sm text-fg-muted">No investments recorded. This is a tracker, not a brokerage: add what you already own.</p>}
          </Card>
          <Card>
            <CardHeader title={t('dash.upcomingBills')} icon={<CalendarClock className="h-4.5 w-4.5" />} />
            {f.upcoming.length ? <ul className="space-y-2">{f.upcoming.slice(0, 4).map((u) => <li key={u.id + u.date} className="flex items-center justify-between text-sm"><div className="min-w-0"><p className="truncate font-medium">{u.title}</p><p className="text-xs text-fg-muted">{formatDate(u.date, locale)}</p></div>{u.amountMinor != null && <Money minor={u.amountMinor} currency={u.currency} className="text-sm" />}</li>)}</ul> : <p className="text-sm text-fg-muted">Nothing due in the next month. Recurring expenses and debt due dates show here.</p>}
          </Card>
        </motion.div>
      </div>

      <motion.div {...item(9)}>
        <Card>
          <CardHeader title={t('dash.recent')} action={<Link to="/expenses" className="text-xs font-medium text-emerald">{t('common.viewAll')}</Link>} />
          {recent.length ? (
            <ul className="divide-y divide-border">{recent.map((tx) => <TransactionRow key={tx.id} tx={tx} catName={catById.get(tx.categoryId ?? '')?.name} icon={catById.get(tx.categoryId ?? '')?.icon} color={catById.get(tx.categoryId ?? '')?.color} accountName={f.accounts.find((a) => a.id === tx.accountId)?.name} locale={locale} />)}</ul>
          ) : <EmptyState title="No transactions yet" body="Use the + button to record your first one. It takes about ten seconds." />}
        </Card>
      </motion.div>
    </div>
  );
}

function HeroStat({ label, value, tone, help }: { label: string; value: React.ReactNode; tone?: 'up' | 'down'; help?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3" title={help}>
      <p className="truncate text-[11px] font-medium text-white/60">{label}</p>
      <p className={cn('font-display text-base font-bold tnum sm:text-lg', tone === 'up' && 'text-emerald-100', tone === 'down' && 'text-[#fdba9b]')}>{value}</p>
    </div>
  );
}
function QuickAction({ icon: I, label, onClick, to }: { icon: typeof Target; label: string; onClick?: () => void; to?: string }) {
  const cls = 'flex min-w-[112px] flex-col items-center gap-2 rounded-2xl border border-border bg-elev p-3 text-center text-xs font-medium transition-all hover:border-emerald/40 hover:shadow-card active:scale-[0.97] sm:min-w-0';
  const inner = <><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald dark:bg-emerald/15"><I className="h-5 w-5" /></span><span className="leading-tight">{label}</span></>;
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}
function InsightIcon({ kind }: { kind: string }) {
  const map = { fact: [Info, 'text-sky'], suggestion: [Lightbulb, 'text-amber'], warning: [AlertTriangle, 'text-rose'], celebration: [PartyPopper, 'text-gold-600'] } as const;
  const [I, c] = map[kind as keyof typeof map] ?? map.fact;
  return <I className={cn('mt-0.5 h-4.5 w-4.5 shrink-0', c)} />;
}

export function TransactionRow({ tx, catName, icon, color, accountName, locale, onClick }: { tx: import('@/db/types').Transaction; catName?: string; icon?: string; color?: string; accountName?: string; locale: string; onClick?: () => void }) {
  const inflow = tx.type === 'income' || tx.type === 'investment_income' || tx.type === 'investment_sell';
  const neutral = tx.type === 'transfer' || tx.type === 'investment_buy' || tx.type === 'debt_payment' || tx.type === 'adjustment';
  const label = tx.type === 'transfer' ? 'Transfer' : tx.type === 'investment_buy' ? 'Investment' : tx.type === 'debt_payment' ? 'Debt payment' : tx.type === 'investment_income' ? 'Investment income' : tx.type === 'investment_sell' ? 'Investment sale' : catName ?? 'Uncategorised';
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <li>
      <Wrapper type={onClick ? 'button' : undefined} onClick={onClick} className={cn('flex w-full items-center gap-3 py-2.5 text-left', onClick && 'rounded-xl px-1 transition-colors hover:bg-muted')}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color ?? '#64748b'}1a`, color: color ?? '#64748b' }}>
          {tx.type === 'transfer' ? <ArrowLeftRight className="h-4 w-4" /> : <Icon name={icon ?? (inflow ? 'Wallet' : 'CircleEllipsis')} className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{tx.merchant || tx.description || label}</span>
          <span className="block truncate text-xs text-fg-muted">{label} · {formatDate(tx.date, locale, { day: 'numeric', month: 'short' })}{accountName ? ` · ${accountName}` : ''}{tx.status === 'expected' ? ' · expected' : ''}{tx.remittance ? ` · → ${tx.remittance.destinationCurrency}` : ''}</span>
        </span>
        <span className={cn('shrink-0 text-sm font-semibold tnum', inflow ? 'text-emerald' : neutral ? 'text-fg-muted' : 'text-fg')}>{inflow ? '+' : neutral ? '' : '−'}<Money minor={tx.amountMinor} currency={tx.currency} /></span>
        {onClick && <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />}
      </Wrapper>
    </li>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-56 rounded-3xl" />
      <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
    </div>
  );
}
export { CheckCircle2 };
