import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ShieldAlert } from 'lucide-react';
import { Button, Input, MoneyInput, ProgressBar } from '@/components/ui';
import { Wordmark } from '@/app/layout/Logo';
import { useT } from '@/i18n';
import { useUI } from '@/store/ui';
import { CURRENCIES, currencyName } from '@/lib/money';
import { appConfig } from '@/config/app.config';
import type { Locale, ProfileType, Priority } from '@/db/types';
import { updateProfile, createAccount } from '@/db/repo';
import { today } from '@/lib/dates';
import { cn } from '@/lib/cn';

const PROFILES: ProfileType[] = ['salaried', 'variable', 'freelancer', 'business', 'student', 'investor', 'other'];
const PRIORITIES: Priority[] = ['control_spending', 'save_regularly', 'pay_debt', 'emergency_fund', 'start_investing', 'buy_property', 'start_business', 'fund_education', 'retirement', 'support_family', 'other'];
const STEPS = 6;

export default function Onboarding() {
  const { t } = useT();
  const { locale, setLocale } = useUI();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [currency, setCurrency] = useState<string>(appConfig.localization.defaultCurrency);
  const [profileType, setProfileType] = useState<ProfileType>('salaried');
  const [priorities, setPriorities] = useState<Priority[]>([]);
  const [income, setIncome] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const featured: readonly string[] = appConfig.localization.featuredCurrencies;

  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); };
  const finish = async () => {
    setBusy(true);
    await updateProfile({ name: name.trim(), locale, currency, profileType, priorities, monthlyIncomeMinor: income, onboardingComplete: true });
    const count = await (await import('@/db/schema')).db.accounts.count();
    if (count === 0) await createAccount({ name: 'Main account', type: 'bank', currency, openingBalanceMinor: 0, openingDate: today(), includeInNetWorth: true, isLiquid: true });
    navigate('/', { replace: true });
  };

  const titles = [t('onb.language'), t('onb.currency'), t('onb.profile'), t('onb.priorities'), t('onb.income'), t('onb.name')];
  const hints = [t('onb.languageHint'), t('onb.currencyHint'), t('onb.profileHint'), t('onb.prioritiesHint'), t('onb.incomeHint'), t('onb.nameHint')];

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-5 py-5"><Wordmark /><span className="text-xs text-fg-muted">{step + 1} / {STEPS}</span></header>
      <div className="mx-auto w-full max-w-xl px-5"><ProgressBar value={(step + 1) / STEPS} label="Onboarding progress" /></div>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 py-6">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section key={step} initial={reduce ? false : { opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -24 * dir }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} className="flex-1">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{titles[step]}</h1>
            <p className="mt-1 text-sm text-fg-muted">{hints[step]}</p>
            <div className="mt-6">
              {step === 0 && (
                <div className="grid grid-cols-2 gap-3">
                  {(['en', 'fr'] as Locale[]).map((l) => <ChoiceCard key={l} active={locale === l} onClick={() => setLocale(l)} title={l === 'en' ? 'English' : 'Français'} sub={l === 'en' ? 'Default' : 'French'} />)}
                  <p className="col-span-2 text-xs text-fg-muted">Arabic and other languages can be added later; the app is built for it.</p>
                </div>
              )}
              {step === 1 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{featured.map((c) => <ChoiceCard key={c} compact active={currency === c} onClick={() => setCurrency(c)} title={c} sub={currencyName(c)} />)}</div>
                  <label className="block text-sm"><span className="mb-1 block font-medium">Another currency</span>
                    <select value={featured.includes(currency) ? '' : currency} onChange={(e) => e.target.value && setCurrency(e.target.value)} className="h-11 w-full rounded-xl border border-border-strong bg-elev px-3"><option value="">Choose…</option>{CURRENCIES.filter((c) => !featured.includes(c.code)).map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}</select>
                  </label>
                </div>
              )}
              {step === 2 && <div className="grid grid-cols-2 gap-2">{PROFILES.map((p) => <ChoiceCard key={p} compact active={profileType === p} onClick={() => setProfileType(p)} title={t(`profile.${p}`)} />)}</div>}
              {step === 3 && <div className="grid grid-cols-2 gap-2">{PRIORITIES.map((p) => <ChoiceCard key={p} compact active={priorities.includes(p)} onClick={() => setPriorities(priorities.includes(p) ? priorities.filter((x) => x !== p) : [...priorities, p])} title={t(`prio.${p}`)} />)}</div>}
              {step === 4 && <MoneyInput label="Monthly income" currency={currency} value={income} onChange={setIncome} autoFocus help="Not shared with anyone. Stored only on this device." />}
              {step === 5 && (
                <div className="space-y-5">
                  <Input label="Your name" placeholder="e.g. Amina" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                  <div className="flex gap-3 rounded-2xl border border-amber/40 bg-amber-soft/50 p-4 text-sm dark:bg-amber/10"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber" /><p>{t('onb.guestNotice')}</p></div>
                </div>
              )}
            </div>
          </motion.section>
        </AnimatePresence>
        <div className="mt-8 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => (step === 0 ? navigate('/welcome') : go(step - 1))}><ArrowLeft className="h-4 w-4" />{t('common.back')}</Button>
          <div className="flex gap-2">
            {(step === 4 || step === 5) && step !== STEPS - 1 && <Button variant="outline" onClick={() => go(step + 1)}>{t('common.skip')}</Button>}
            {step < STEPS - 1 ? <Button onClick={() => go(step + 1)}>{t('common.next')}<ArrowRight className="h-4 w-4" /></Button> : <Button size="lg" loading={busy} onClick={finish}>{t('onb.finish')}<Check className="h-4 w-4" /></Button>}
          </div>
        </div>
      </main>
    </div>
  );
}

function ChoiceCard({ active, onClick, title, sub, compact }: { active: boolean; onClick: () => void; title: string; sub?: string; compact?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn('rounded-2xl border text-left transition-all active:scale-[0.98]', compact ? 'px-3.5 py-3' : 'p-5', active ? 'border-emerald bg-emerald-50 shadow-sm dark:bg-emerald/15' : 'border-border bg-elev hover:border-border-strong')}>
      <span className="flex items-center justify-between gap-2"><span className={cn('font-display font-semibold', compact ? 'text-sm' : 'text-lg')}>{title}</span>{active && <Check className="h-4 w-4 text-emerald" />}</span>
      {sub && <span className="mt-0.5 block text-xs text-fg-muted">{sub}</span>}
    </button>
  );
}
