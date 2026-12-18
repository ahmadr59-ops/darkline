import { describe, expect, it } from 'vitest';
import { enDict, faDict, I18nManager, toPersianDigits } from '../../src/i18n/i18n';

describe('I18n RTL/LTR & Dictionary Parity', () => {
  it('maintains 100% identical non-empty keys between en.json and fa.json', () => {
    const enKeys = Object.keys(enDict).sort();
    const faKeys = Object.keys(faDict).sort();

    expect(faKeys).toEqual(enKeys);
    for (const key of enKeys) {
      expect((enDict as Record<string, string>)[key]?.trim().length).toBeGreaterThan(0);
      expect((faDict as Record<string, string>)[key]?.trim().length).toBeGreaterThan(0);
    }
  });

  it('switches direction cleanly and formats Persian digits in fa locale', () => {
    const i18n = new I18nManager('fa');
    expect(i18n.getDirection()).toBe('rtl');
    expect(toPersianDigits('2026-12-17')).toBe('۲۰۲۶-۱۲-۱۷');
    expect(i18n.formatNumber(12345)).toBe('۱۲۳۴۵');
    expect(i18n.t('hud.vault', { n: '01', total: '85' })).toBe('خزانه 01/85');
    expect(i18n.t('hud.vault', { n: 1, total: 85 })).toBe('خزانه ۱/۸۵');

    i18n.setLocale('en');
    expect(i18n.getDirection()).toBe('ltr');
    expect(i18n.formatNumber(12345)).toBe('12345');
    expect(i18n.t('hud.vault', { n: 1, total: 85 })).toBe('VAULT 1/85');
  });
});
