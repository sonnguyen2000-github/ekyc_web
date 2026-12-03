import { createContext, useContext, useEffect, useMemo } from 'react';
import {
  detectLangFromUrl,
  TRANSLATIONS,
  type SupportedLang,
  type Translations,
} from './translations';

interface I18nContextValue {
  lang: SupportedLang;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  t: TRANSLATIONS.vi,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const value = useMemo<I18nContextValue>(() => {
    const lang = detectLangFromUrl();
    return { lang, t: TRANSLATIONS[lang] };
  }, []);

  useEffect(() => {
    document.documentElement.lang = value.lang;
    document.title = value.t.docTitle;
  }, [value]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
