import { useCallback } from 'react';
import { en, type MessageKey } from './en';
import { fr } from './fr';
import { useUI } from '@/store/ui';
import type { Locale } from '@/db/types';

const dictionaries: Record<Locale, Partial<Record<MessageKey, string>>> = { en, fr };

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[locale]?.[key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  return s;
}

export function useT() {
  const locale = useUI((s) => s.locale);
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
  return { t, locale };
}
export type { MessageKey };
