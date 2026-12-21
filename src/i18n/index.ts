import en from './en.json';

/**
 * Minimal i18n for the clinic screens. English ships now; Hindi (hi.json)
 * and Gujarati (gu.json) can be added with the same keys, and missing keys
 * fall back to English.
 *
 *   t('setup.invoicePrefixHint', { example: 'INV/2026-27/000001' })
 */
export type Lang = 'en' | 'hi' | 'gu';
type Dict = Record<string, string>;

const dictionaries: Partial<Record<Lang, Dict>> = { en };
let current: Lang = 'en';

export const setLanguage = (lang: Lang) => { if (dictionaries[lang]) current = lang; };
export const getLanguage = () => current;

export const t = (key: string, vars?: Record<string, string | number>): string => {
    const raw = dictionaries[current]?.[key] ?? (en as Dict)[key] ?? key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
};
