import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, Menu, Plus, Eye, EyeOff, Moon, Sun, WifiOff, CloudOff, Cloud, X, RotateCcw, LogOut } from 'lucide-react';
import { NAV } from '../nav';
import { useT } from '@/i18n';
import { useUI } from '@/store/ui';
import { cn } from '@/lib/cn';
import { Wordmark, LogoMark } from './Logo';
import { Button, Skeleton } from '@/components/ui';
import { QuickAddDialog } from '@/features/transactions/QuickAddDialog';
import { getDataMode, setDataMode } from '@/db/schema';
import { useOnline } from '@/app/useOnline';
import { useSyncStatus } from '@/sync/useSyncStatus';
import { resetDemo } from '@/demo/seed';

function PageFallback() {
  return (
    <div className="space-y-4 p-1" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function AppShell() {
  const { t } = useT();
  const { sidebarCollapsed, toggleSidebar, privacyMode, togglePrivacy, setTheme, openQuickAdd } = useUI();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const reduce = useReducedMotion();
  const online = useOnline();
  const demo = getDataMode() === 'demo';
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const primary = NAV.filter((n) => n.mobilePrimary);

  return (
    <div className="flex min-h-dvh bg-bg">
      {/* Desktop sidebar */}
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-elev/70 backdrop-blur-xl transition-[width] duration-200 lg:flex', sidebarCollapsed ? 'w-[76px]' : 'w-[260px]')}>
        <div className={cn('flex h-16 items-center px-4', sidebarCollapsed ? 'justify-center' : 'justify-between')}>
          {sidebarCollapsed ? <LogoMark size={34} /> : <Wordmark />}
          {!sidebarCollapsed && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Collapse sidebar" onClick={toggleSidebar}><ChevronLeft className="h-4 w-4" /></Button>}
        </div>
        <nav className="scrollbar-none flex-1 overflow-y-auto px-3 py-2" aria-label="Primary">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} title={sidebarCollapsed ? t(n.key) : undefined} className={({ isActive }) => cn('group relative mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'text-emerald' : 'text-fg-muted hover:bg-muted hover:text-fg', sidebarCollapsed && 'justify-center px-0')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="sidebar-active" className="absolute inset-0 rounded-xl bg-emerald-50 dark:bg-emerald/15" transition={{ duration: reduce ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }} />}
                  <n.icon className="relative h-5 w-5 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed && <span className="relative truncate">{t(n.key)}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {sidebarCollapsed && <div className="p-3"><Button variant="ghost" size="icon" className="w-full" aria-label="Expand sidebar" onClick={toggleSidebar}><Menu className="h-5 w-5" /></Button></div>}
        {!sidebarCollapsed && <div className="border-t border-border p-3 text-[11px] text-fg-muted">STWM Conference 2026 Edition</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border glass px-3 sm:h-16 sm:px-6">
          <div className="flex items-center gap-2 lg:hidden"><LogoMark size={30} /><span className="font-display text-[15px] font-bold tracking-tight">Wealth Compass</span></div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-1">
            <StatusPill online={online} />
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={privacyMode ? 'Show amounts' : 'Hide amounts'} aria-pressed={privacyMode} onClick={togglePrivacy}>{privacyMode ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}</Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Toggle theme" onClick={() => setTheme(isDark ? 'light' : 'dark')}>{isDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}</Button>
            <Button variant="primary" size="sm" className="ml-1 hidden sm:inline-flex" onClick={() => openQuickAdd('expense')}><Plus className="h-4 w-4" />{t('nav.add')}</Button>
          </div>
        </header>

        {demo && <DemoBanner />}
        {!online && <div className="flex items-center justify-center gap-2 bg-amber-soft px-4 py-1.5 text-xs font-medium text-amber dark:bg-amber/20" role="status"><WifiOff className="h-3.5 w-3.5" />{t('common.offline')}</div>}

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 lg:pb-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={location.pathname.split('/')[1] ?? ''} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
              <Suspense fallback={<PageFallback />}><Outlet /></Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-30 glass border-t border-border lg:hidden safe-bottom" aria-label="Primary mobile">
          <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-2">
            {primary.slice(0, 2).map((n) => <MobileLink key={n.to} to={n.to} label={t(n.key)} Icon={n.icon} />)}
            <div className="flex justify-center">
              <button type="button" onClick={() => openQuickAdd('expense')} aria-label={t('nav.add')} className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full emerald-gradient text-white shadow-float ring-4 ring-bg transition-transform active:scale-95"><Plus className="h-7 w-7" /></button>
            </div>
            {primary.slice(2, 3).map((n) => <MobileLink key={n.to} to={n.to} label={t(n.key)} Icon={n.icon} />)}
            <button type="button" onClick={() => setMenuOpen(true)} className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium text-fg-muted" aria-haspopup="dialog" aria-expanded={menuOpen}><Menu className="h-5 w-5" />{t('nav.more')}</button>
          </div>
        </nav>

        <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
        <QuickAddDialog />
      </div>
    </div>
  );
}

function MobileLink({ to, label, Icon }: { to: string; label: string; Icon: typeof Plus }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors', isActive ? 'text-emerald' : 'text-fg-muted')}>
      <Icon className="h-5 w-5" aria-hidden="true" /><span className="truncate max-w-[64px]">{label}</span>
    </NavLink>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <motion.div role="dialog" aria-label="All modules" initial={reduce ? { opacity: 0 } : { y: 60 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 60, opacity: 0 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-elev p-4 pb-8 shadow-float safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border-strong" />
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-semibold">All modules</h2><Button variant="ghost" size="icon" className="h-9 w-9" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></Button></div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-2 rounded-2xl border border-border p-3 text-center text-xs font-medium transition-colors', isActive ? 'border-emerald bg-emerald-50 text-emerald dark:bg-emerald/15' : 'text-fg-muted hover:bg-muted')}>
                  <n.icon className="h-5 w-5" aria-hidden="true" /><span className="leading-tight">{t(n.key)}</span>
                </NavLink>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function StatusPill({ online }: { online: boolean }) {
  const { t } = useT();
  const status = useSyncStatus();
  if (!online) return <span className="hidden items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-medium text-amber dark:bg-amber/20 sm:inline-flex" title={t('common.offline')}><WifiOff className="h-3.5 w-3.5" />Offline</span>;
  if (status.cloudEnabled) {
    if (status.pending > 0) return <span className="hidden items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-fg-muted sm:inline-flex" title={t('common.syncPending')}><CloudOff className="h-3.5 w-3.5" />{status.pending} pending</span>;
    return <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald dark:bg-emerald/15 sm:inline-flex" title={t('common.synced')}><Cloud className="h-3.5 w-3.5" />Synced</span>;
  }
  return <span className="hidden items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-fg-muted sm:inline-flex" title={t('common.savedOnDevice')}>{t('common.savedOnDevice')}</span>;
}

function DemoBanner() {
  const { t } = useT();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-gold-100 px-4 py-1.5 text-xs font-medium text-[#6b5418] dark:bg-gold/15 dark:text-gold" role="status">
      <span>{t('demo.banner')}</span>
      <span className="flex gap-3">
        <button className="inline-flex items-center gap-1 underline underline-offset-2" disabled={busy} onClick={async () => { setBusy(true); await resetDemo(); setBusy(false); navigate('/'); }}><RotateCcw className="h-3 w-3" />{t('demo.reset')}</button>
        <button className="inline-flex items-center gap-1 underline underline-offset-2" onClick={() => { setDataMode('live'); window.location.href = '/'; }}><LogOut className="h-3 w-3" />{t('demo.exit')}</button>
      </span>
    </div>
  );
}
