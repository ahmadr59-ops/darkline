import type { LocaleCode } from '../i18n/i18n';

const FA_RANK_TITLES: Readonly<Record<string, string>> = {
  Initiate: 'تازه‌کار',
  Lookout: 'دیده‌بان',
  Pickpocket: 'چابک‌دست',
  Runner: 'دونده سایه',
  Prowler: 'شکارچی شب',
  Lockpick: 'کلیدساز',
  Infiltrator: 'نفوذگر',
  Shadow: 'سایه',
  Nightblade: 'تیغ شب',
  'Vault Breaker': 'خزانه‌شکن',
  'Ghost Hand': 'دست شبح',
  'Laser Dancer': 'رقصنده لیزر',
  Specter: 'طیف',
  'Phantom Agent': 'مأمور شبح',
  Cipher: 'رمزشکن',
  Wraith: 'سایه‌روح',
  Eclipse: 'کسوف',
  'Master Thief': 'استاد دزد',
  'Apex Shadow': 'اوج سایه',
  'Grand Phantom': 'شبح اعظم',
};

export function localizeRankTitle(title: string, locale: LocaleCode): string {
  if (locale === 'fa') {
    return FA_RANK_TITLES[title] ?? title;
  }
  return title;
}
