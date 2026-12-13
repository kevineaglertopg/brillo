/**
 * Minimal i18n: Spanish (default) and English.
 *
 * - UI text is written inline as pairs: t('Reservas', 'Bookings').
 * - Text produced elsewhere in Spanish (server messages, notifications, booking
 *   history, checklist items, labels from core) goes through tr(), which looks it
 *   up in the dictionary in ./dict and falls back to the original text.
 */
import { translateToEnglish } from './dict';

export type Lang = 'es' | 'en';
export const LANGS: Lang[] = ['es', 'en'];
export const LANG_COOKIE = 'naki_lang';

export const isLang = (v: unknown): v is Lang => v === 'es' || v === 'en';

export interface I18n {
  lang: Lang;
  /** Pick the text for the current language. */
  t: (es: string, en: string) => string;
  /** Translate a Spanish text produced by the server or the domain (falls back to the original). */
  tr: (es: string | null | undefined) => string;
  /** Locale for Intl formatting (dates). Money keeps the Chilean format in both languages. */
  locale: string;
}

export function makeI18n(lang: Lang): I18n {
  return {
    lang,
    t: (es, en) => (lang === 'en' ? en : es),
    tr: (s) => (s == null ? '' : lang === 'en' ? translateToEnglish(s) : s),
    locale: lang === 'en' ? 'en-US' : 'es-CL',
  };
}

/** Choose a language from an Accept-Language header (English speakers get English by default). */
export function langFromAcceptLanguage(header: string | null | undefined): Lang {
  if (!header) return 'es';
  const first = header
    .split(',')
    .map((p) => {
      const [tag, q] = p.trim().split(';q=');
      return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q)
    .find((x) => x.tag.startsWith('es') || x.tag.startsWith('en'));
  return first?.tag.startsWith('en') ? 'en' : 'es';
}
