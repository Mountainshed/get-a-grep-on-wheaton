/** The site's languages. English is the default at "/", Spanish lives at "/es/". */
export const LANGS = ['en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

/** Locale for Intl date formatting. US Spanish, for the Spanish speakers who live here. */
export const LOCALES: Record<Lang, string> = { en: 'en-US', es: 'es-US' };

/** Home page path for each language. */
export const HOME_PATH: Record<Lang, string> = { en: '/', es: '/es/' };

/** Name of each language, written in that language (for the switcher). */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', es: 'Español' };
