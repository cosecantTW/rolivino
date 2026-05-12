/**
 * UI i18n — UI chrome strings keyed by dot-notation, separate from content LocalizedString.
 * Format tokens in messages with {name}. Falls back to default locale, then key itself.
 */

import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import type { LocalizedString } from '../types/universe';
import en from './i18n/en.json';
import ja from './i18n/ja.json';
import zhTW from './i18n/zh-TW.json';

export type UiLocale = 'zh-TW' | 'en' | 'ja';

const DICTS: Record<UiLocale, Record<string, string>> = {
  'zh-TW': zhTW as Record<string, string>,
  en: en as Record<string, string>,
  ja: ja as Record<string, string>,
};

export const SUPPORTED_UI_LOCALES: UiLocale[] = ['zh-TW', 'en', 'ja'];
const DEFAULT_LOCALE: UiLocale = 'zh-TW';
const STORAGE_KEY = 'rolivino:ui_locale';

function format(message: string, vars: Record<string, string | number> | undefined): string {
  if (!vars) return message;
  return message.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

interface I18nContextValue {
  locale: UiLocale;
  setLocale: (loc: UiLocale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  loc: (s: LocalizedString | undefined, fallback?: string) => string;
}

const Ctx = createContext<I18nContextValue | undefined>(undefined);

function detectInitialLocale(): UiLocale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored && SUPPORTED_UI_LOCALES.includes(stored as UiLocale)) return stored as UiLocale;
  const browser = navigator.language ?? '';
  if (browser.startsWith('zh')) return 'zh-TW';
  if (browser.startsWith('ja')) return 'ja';
  if (browser.startsWith('en')) return 'en';
  return DEFAULT_LOCALE;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>(detectInitialLocale);

  const setLocale = useCallback((loc: UiLocale) => {
    setLocaleState(loc);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, loc);
      document.documentElement.lang = loc;
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = DICTS[locale];
      const fallback = DICTS[DEFAULT_LOCALE];
      const raw = dict[key] ?? fallback[key] ?? key;
      return format(raw, vars);
    },
    [locale],
  );

  const loc = useCallback(
    (s: LocalizedString | undefined, fallback = ''): string => {
      if (s === undefined) return fallback;
      if (typeof s === 'string') return s;
      return s[locale] ?? s[DEFAULT_LOCALE] ?? Object.values(s)[0] ?? fallback;
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t, loc }), [locale, setLocale, t, loc]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}
