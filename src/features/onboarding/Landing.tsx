import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Sparkles, ShieldCheck, WifiOff, Gift, Trophy, BookOpen, QrCode } from 'lucide-react';
import { Button } from '@/components/ui';
import { Wordmark } from '@/app/layout/Logo';
import { appConfig } from '@/config/app.config';
import { useT } from '@/i18n';
import { enterDemo } from '@/demo/seed';
import { useProfile } from '@/db/hooks';
import { formatDate } from '@/lib/dates';

export default function Landing() {
  const { t, locale } = useT();
  const navigate = useNavigate();
  const profile = useProfile();
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const c = appConfig.conference;
  const fade = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.08 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] as const } });
  return (
    <div className="min-h-dvh hero-gradient text-white">
      <div className="mx-auto flex max-w-5xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between">
          <Wordmark light />
          {profile?.onboardingComplete && <Link to="/" className="text-sm font-medium text-white/80 hover:text-white">Open my dashboard →</Link>}
        </header>
        <main className="flex flex-1 flex-col items-center py-12 text-center sm:py-20">
          {c.enabled && (
            <motion.div {...fade(0)} className="mb-6 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-white/5 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold">
              <Gift className="h-3.5 w-3.5" />{c.shortName} · {c.theme}
            </motion.div>
          )}
          <motion.h1 {...fade(1)} className="font-display max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            {c.enabled ? 'Your Journey to Building Wealth Begins Here.' : t('onb.welcomeTitle')}
          </motion.h1>
          <motion.p {...fade(2)} className="mt-5 max-w-xl text-base text-white/75 sm:text-lg">
            {c.enabled ? 'A complimentary financial management tool created to help you take greater control of your financial future.' : t('onb.welcomeBody')}
          </motion.p>
          <motion.div {...fade(3)} className="mt-9 flex w-full max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => navigate('/onboarding')}>{t('onb.start')}<ArrowRight className="h-4 w-4" /></Button>
            <Button size="lg" variant="outline" className="w-full border-white/30 text-white hover:bg-white/10 sm:w-auto" loading={busy} onClick={async () => { setBusy(true); await enterDemo(); }}><Sparkles className="h-4 w-4" />{t('onb.demo')}</Button>
          </motion.div>
          <motion.p {...fade(4)} className="mt-4 text-xs text-white/55">Free. No bank connection. No payment. Your records stay on your device unless you choose to sync.</motion.p>

          <motion.div {...fade(5)} className="mt-14 grid w-full gap-3 sm:grid-cols-3">
            {[
              { icon: WifiOff, title: 'Works offline', body: 'Install it once; record income and spending without data.' },
              { icon: ShieldCheck, title: 'Private by design', body: 'No one at the conference can see your numbers. Export or delete anytime.' },
              { icon: Trophy, title: '30-day challenge', body: 'Know → Control → Protect → Grow, one small step a day.' },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-left backdrop-blur">
                <f.icon className="mb-3 h-5 w-5 text-gold" />
                <p className="font-display font-semibold">{f.title}</p>
                <p className="mt-1 text-sm text-white/65">{f.body}</p>
              </div>
            ))}
          </motion.div>

          <motion.div {...fade(6)} className="mt-10 grid w-full gap-3 text-left sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">Know → Control → Grow → Protect → Build</p>
              <p className="mt-2 text-sm text-white/70">Every screen answers one of seven questions: How much do I have? What am I earning? Where is it going? Am I within my means? How much am I saving? Am I progressing? What should I do next?</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold"><BookOpen className="h-3.5 w-3.5" />Wealth Academy inside</p>
              <p className="mt-2 text-sm text-white/70">Twelve short lessons, from understanding money to building long-term wealth, with plain-language examples for everyday earners.</p>
            </div>
          </motion.div>
        </main>
        <footer className="mt-auto border-t border-white/10 pt-5 text-xs text-white/50">
          <p>{c.enabled && <>{c.name} · {c.city}, {c.country} · {formatDate(c.date, locale)} · Presented by {c.presenter.name}. </>}{c.presenter.note}</p>
          <p className="mt-2 flex items-center gap-1.5"><QrCode className="h-3.5 w-3.5" />Attendees: scan the QR code shown on stage, or open this page on your phone and tap "Add to Home Screen".</p>
          <p className="mt-2">{appConfig.legal.disclaimer}</p>
        </footer>
      </div>
    </div>
  );
}
