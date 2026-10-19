import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '@/db/types';

type Theme = 'light' | 'dark' | 'system';
interface UIState {
  theme: Theme;
  locale: Locale;
  sidebarCollapsed: boolean;
  privacyMode: boolean; // hides amounts on screen
  quickAddOpen: boolean;
  quickAddType: 'expense' | 'income' | 'transfer' | null;
  setTheme: (t: Theme) => void;
  setLocale: (l: Locale) => void;
  toggleSidebar: () => void;
  togglePrivacy: () => void;
  openQuickAdd: (type?: 'expense' | 'income' | 'transfer') => void;
  closeQuickAdd: () => void;
}

export const useUI = create<UIState>()(
  persist(
    (set) => ({
      theme: 'system',
      locale: 'en',
      sidebarCollapsed: false,
      privacyMode: false,
      quickAddOpen: false,
      quickAddType: null,
      setTheme: (theme) => { applyTheme(theme); set({ theme }); },
      setLocale: (locale) => set({ locale }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      togglePrivacy: () => set((s) => ({ privacyMode: !s.privacyMode })),
      openQuickAdd: (type = 'expense') => set({ quickAddOpen: true, quickAddType: type }),
      closeQuickAdd: () => set({ quickAddOpen: false }),
    }),
    { name: 'wc:ui', partialize: (s) => ({ theme: s.theme, locale: s.locale, sidebarCollapsed: s.sidebarCollapsed, privacyMode: s.privacyMode }) },
  ),
);

export function applyTheme(theme: Theme) {
  try {
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('wc:theme', theme === 'system' ? '' : theme);
    const meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (meta) meta.setAttribute('content', dark ? '#0b1524' : '#F8F9F7');
  } catch { /* SSR / tests */ }
}
