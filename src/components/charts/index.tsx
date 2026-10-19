import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney, type Minor } from '@/lib/money';
import { useUI } from '@/store/ui';
import { formatMonth } from '@/lib/dates';

export const CHART = { income: '#087f63', expense: '#c2410c', net: '#101d30', netDark: '#d9bc76', invest: '#d9bc76', grid: 'var(--chart-grid)', muted: '#64748b' };

function useDark() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

interface TipProps { active?: boolean; payload?: ReadonlyArray<{ dataKey?: unknown; name?: unknown; value?: unknown; color?: string }>; label?: unknown }
function MoneyTooltip({ active, payload, label, currency, locale }: TipProps & { currency: string; locale: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl glass px-3 py-2 text-xs shadow-float">
      <p className="mb-1 font-semibold">{typeof label === 'string' && /^\d{4}-\d{2}$/.test(label) ? formatMonth(label, locale) : String(label ?? '')}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 tnum"><span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />{String(p.name ?? '')}: {formatMoney(Number(p.value ?? 0), currency, { locale })}</p>
      ))}
    </div>
  );
}

export function IncomeExpenseChart({ data, currency, height = 220 }: { data: { month: string; incomeMinor: Minor; spendingMinor: Minor }[]; currency: string; height?: number }) {
  const { locale } = useUI();
  const compact = (v: number) => formatMoney(v, currency, { compact: true, hideSymbol: true, locale });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} barGap={4} barCategoryGap="28%" margin={{ left: -8, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="month" tickFormatter={(m: string) => formatMonth(m, locale).split(' ')[0] ?? m} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={compact} axisLine={false} tickLine={false} width={48} />
        <Tooltip cursor={{ fill: 'rgba(8,127,99,0.06)' }} content={(p) => <MoneyTooltip {...(p as TipProps)} currency={currency} locale={locale} />} />
        <Bar dataKey="incomeMinor" name="Income" fill={CHART.income} radius={[6, 6, 0, 0]} isAnimationActive animationDuration={700} />
        <Bar dataKey="spendingMinor" name="Spending" fill={CHART.expense} radius={[6, 6, 0, 0]} isAnimationActive animationDuration={700} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data, currency, height = 220, inner = 58, outer = 86 }: { data: { name: string; value: Minor; color: string }[]; currency: string; height?: number; inner?: number; outer?: number }) {
  const { locale } = useUI();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={inner} outerRadius={outer} paddingAngle={2} stroke="none" isAnimationActive animationDuration={800}>
          {data.map((d, i) => <Cell key={i} fill={d.color} />)}
        </Pie>
        <Tooltip content={(p) => <MoneyTooltip {...(p as TipProps)} currency={currency} locale={locale} />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function TrendArea({ data, dataKey, currency, color = CHART.income, height = 200, xKey = 'month', name = 'Value' }: { data: ReadonlyArray<object>; dataKey: string; currency: string; color?: string; height?: number; xKey?: string; name?: string }) {
  const { locale } = useUI();
  const compact = (v: number) => formatMoney(v, currency, { compact: true, hideSymbol: true, locale });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data as object[]} margin={{ left: -8, right: 4, top: 8 }}>
        <defs>
          <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.35} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tickFormatter={(m: string) => (/^\d{4}-\d{2}$/.test(m) ? (formatMonth(m, locale).split(' ')[0] ?? m) : m)} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={compact} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={(p) => <MoneyTooltip {...(p as TipProps)} currency={currency} locale={locale} />} />
        <Area type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2.5} fill={`url(#grad-${dataKey})`} isAnimationActive animationDuration={900} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MultiLine({ data, lines, currency, height = 220, xKey = 'label' }: { data: ReadonlyArray<object>; lines: { key: string; name: string; color: string; dashed?: boolean }[]; currency: string; height?: number; xKey?: string }) {
  const { locale } = useUI();
  const dark = useDark();
  const compact = (v: number) => formatMoney(v, currency, { compact: true, hideSymbol: true, locale });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data as object[]} margin={{ left: -8, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={compact} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={(p) => <MoneyTooltip {...(p as TipProps)} currency={currency} locale={locale} />} />
        {lines.map((l) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color === 'net' ? (dark ? CHART.netDark : CHART.net) : l.color} strokeWidth={2.5} dot={false} strokeDasharray={l.dashed ? '5 4' : undefined} isAnimationActive animationDuration={900} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
