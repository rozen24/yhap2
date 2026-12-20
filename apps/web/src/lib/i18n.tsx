'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'bn' | 'en';
type Theme = 'light' | 'dark';

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Pick the text for the active language: t('বাংলা', 'English'). */
  t: (bn: string, en: string) => string;
  theme: Theme;
  toggleTheme: () => void;
}

const Ctx = createContext<I18n>({ lang: 'bn', setLang: () => {}, t: (bn) => bn, theme: 'light', toggleTheme: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('bn');
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const l = localStorage.getItem('yhap_lang');
    if (l === 'en' || l === 'bn') setLangState(l);
    if (localStorage.getItem('yhap_theme') === 'dark') setTheme('dark');
  }, []);
  useEffect(() => {
    document.documentElement.dataset.lang = lang;
    document.documentElement.lang = lang;
    localStorage.setItem('yhap_lang', lang);
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('yhap_theme', theme);
  }, [theme]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (bn, en) => (lang === 'bn' ? bn : en), theme, toggleTheme: () => setTheme((x) => (x === 'dark' ? 'light' : 'dark')) }),
    [lang, setLang, theme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

/** Numbers and dates in the reader's language (Bengali digits for বাংলা). */
export function useFmt() {
  const { lang } = useLang();
  return useMemo(() => {
    const loc = lang === 'bn' ? 'bn-BD' : 'en-GB';
    const nf = new Intl.NumberFormat(loc);
    const df = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeZone: 'Asia/Dhaka' });
    const dtf = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
    return {
      n: (x: number | null | undefined) => (x == null ? '–' : nf.format(x)),
      /** Digits only, no thousands separators (phone numbers, codes). */
      digits: (x: string) => (lang === 'bn' ? x.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : x),
      pct: (x: number) => `${nf.format(Math.round(x))}%`,
      date: (d: string | Date | null | undefined) => (d ? df.format(new Date(d)) : '–'),
      dateTime: (d: string | Date | null | undefined) => (d ? dtf.format(new Date(d)) : '–'),
    };
  }, [lang]);
}

/** Inline script for <head>: applies the saved language and theme before first paint. */
export const THEME_BOOT_SCRIPT = `try{var d=document.documentElement,l=localStorage.getItem('yhap_lang')||'bn',t=localStorage.getItem('yhap_theme')||'light';d.dataset.lang=l;d.lang=l;d.dataset.theme=t}catch(e){}`;
