import enDict from './en.json';
import faDict from './fa.json';

export type LocaleCode = 'fa' | 'en';
export type TranslationDictionary = typeof enDict;
export type TranslationKey = keyof TranslationDictionary;

const DICTS: Readonly<Record<LocaleCode, TranslationDictionary>> = {
  en: enDict,
  fa: faDict,
};

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export class I18nManager {
  private locale: LocaleCode;

  constructor(initialLocale: LocaleCode = 'en') {
    this.locale = initialLocale;
  }

  public getLocale(): LocaleCode {
    return this.locale;
  }

  public setLocale(locale: LocaleCode): void {
    this.locale = locale;
  }

  public getDirection(): 'rtl' | 'ltr' {
    return this.locale === 'fa' ? 'rtl' : 'ltr';
  }

  public formatNumber(value: number | string): string {
    const raw = String(value);
    return this.locale === 'fa' ? toPersianDigits(raw) : raw;
  }

  public t(
    key: TranslationKey | string,
    vars?: Readonly<Record<string, string | number>>,
  ): string {
    const dict = DICTS[this.locale] as Record<string, string>;
    const fallback = DICTS.en as Record<string, string>;
    let text = dict[key] ?? fallback[key] ?? key;

    if (vars) {
      for (const [varName, varVal] of Object.entries(vars)) {
        const formatted =
          typeof varVal === 'number' ? this.formatNumber(varVal) : String(varVal);
        text = text.replaceAll(`{${varName}}`, formatted);
      }
    }

    return text;
  }

  public applyToDocument(): void {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = this.locale;
    document.documentElement.dir = this.getDirection();
  }
}

export const SUPPORTED_LOCALES: readonly LocaleCode[] = ['fa', 'en'];
export { enDict, faDict };
