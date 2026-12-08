import { dedicatedModelFor } from './dedicated-registry'
/** Translation availability is model coverage, not a claim of measured quality. */
export const languageCatalog = {
  en: { name: 'English', english: 'English', flag: '🇬🇧', lang: 'en', speech: 'english', direction: 'ltr' },
  vi: { name: 'Tiếng Việt', english: 'Vietnamese', flag: '🇻🇳', lang: 'vi', speech: 'vietnamese', direction: 'ltr' },
  zh: { name: '简体中文', english: 'Chinese, Simplified', flag: '🇨🇳', lang: 'zh-Hans', speech: 'chinese', direction: 'ltr' },
  es: { name: 'Español', english: 'Spanish', flag: '🇪🇸', lang: 'es', speech: 'spanish', direction: 'ltr' },
  fr: { name: 'Français', english: 'French', flag: '🇫🇷', lang: 'fr', speech: 'french', direction: 'ltr' },
  de: { name: 'Deutsch', english: 'German', flag: '🇩🇪', lang: 'de', speech: 'german', direction: 'ltr' },
  it: { name: 'Italiano', english: 'Italian', flag: '🇮🇹', lang: 'it', speech: 'italian', direction: 'ltr' },
  pt: { name: 'Português', english: 'Portuguese', flag: '🇵🇹', lang: 'pt', speech: 'portuguese', direction: 'ltr' },
  ja: { name: '日本語', english: 'Japanese', flag: '🇯🇵', lang: 'ja', speech: 'japanese', direction: 'ltr' },
  ko: { name: '한국어', english: 'Korean', flag: '🇰🇷', lang: 'ko', speech: 'korean', direction: 'ltr' },
  ar: { name: 'العربية', english: 'Arabic', flag: '🇸🇦', lang: 'ar', speech: 'arabic', direction: 'rtl' },
  hi: { name: 'हिन्दी', english: 'Hindi', flag: '🇮🇳', lang: 'hi', speech: 'hindi', direction: 'ltr' },
} as const
export type Language = keyof typeof languageCatalog
export type CardLanguage = 'en' | 'vi' | 'zh'
export const languageCodes = Object.keys(languageCatalog) as Language[]
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(languageCatalog,value)
export const isCardLanguage = (value: Language): value is CardLanguage => value==='en'||value==='vi'||value==='zh'
export const isOpusPair = (from: Language,to: Language) => Boolean(dedicatedModelFor(from,to))
