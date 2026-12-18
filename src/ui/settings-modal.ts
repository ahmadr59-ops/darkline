import type { SaveDataV1 } from '../core/types';
import type { I18nManager, LocaleCode } from '../i18n/i18n';

export interface SettingsCallbacks {
  readonly onLanguageChange: (lang: LocaleCode) => void;
  readonly onToggleSetting: (
    key: 'sfxEnabled' | 'musicEnabled' | 'hapticsEnabled' | 'reducedMotion' | 'highContrastColorblind' | 'analyticsConsent',
  ) => void;
  readonly onResetConfirmed: () => void;
  readonly onClose: () => void;
}

export class SettingsModalView {
  private readonly container: HTMLElement;
  private resetArmed = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public resetConfirmationState(): void {
    this.resetArmed = false;
  }

  public render(save: SaveDataV1, i18n: I18nManager): void {
    const s = save.settings;
    const onLabel = i18n.t('settings.on');
    const offLabel = i18n.t('settings.off');

    const toggleRow = (
      settingKey:
        | 'sfxEnabled'
        | 'musicEnabled'
        | 'hapticsEnabled'
        | 'reducedMotion'
        | 'highContrastColorblind'
        | 'analyticsConsent',
      title: string,
      value: boolean,
      sub?: string,
    ): string => `
      <div class="list-item ${value ? 'unlocked' : ''}">
        <div>
          <strong>${title}</strong>
          ${sub ? `<small>${sub}</small>` : ''}
        </div>
        <button
          type="button"
          class="btn-secondary toggle-pill ${value ? 'is-on' : ''}"
          data-setting-toggle="${settingKey}"
        >${value ? onLabel : offLabel}</button>
      </div>
    `;

    const resetSection = this.resetArmed
      ? `
        <div class="reset-confirm-box">
          <p class="reset-warning">${i18n.t('settings.resetWarning')}</p>
          <div class="btn-row">
            <button type="button" class="btn-primary danger" data-settings-action="reset-confirm">${i18n.t('settings.resetConfirm')}</button>
            <button type="button" class="btn-secondary" data-settings-action="reset-cancel">${i18n.t('common.cancel')}</button>
          </div>
        </div>
      `
      : `
        <button type="button" class="btn-secondary danger-outline" data-settings-action="reset-arm">${i18n.t('settings.resetStep1')}</button>
      `;

    this.container.innerHTML = `
      <div class="card">
        <h2 class="result-title">${i18n.t('settings.title')}</h2>

        <div class="list-scroll" style="max-height:54dvh;">
          <div class="list-item unlocked">
            <div><strong>${i18n.t('settings.language')}</strong></div>
            <div class="btn-row" style="width:auto; min-width:160px;">
              <button type="button" class="btn-secondary toggle-pill ${s.language === 'fa' ? 'is-on' : ''}" data-lang-select="fa">${i18n.t('settings.langFa')}</button>
              <button type="button" class="btn-secondary toggle-pill ${s.language === 'en' ? 'is-on' : ''}" data-lang-select="en">${i18n.t('settings.langEn')}</button>
            </div>
          </div>

          ${toggleRow('sfxEnabled', i18n.t('settings.sfx'), s.sfxEnabled)}
          ${toggleRow('musicEnabled', i18n.t('settings.music'), s.musicEnabled)}
          ${toggleRow('hapticsEnabled', i18n.t('settings.haptics'), s.hapticsEnabled)}
          ${toggleRow('reducedMotion', i18n.t('settings.reducedMotion'), s.reducedMotion, i18n.t('settings.reducedMotionSub'))}
          ${toggleRow('highContrastColorblind', i18n.t('settings.highContrast'), s.highContrastColorblind, i18n.t('settings.highContrastSub'))}
          ${toggleRow('analyticsConsent', i18n.t('settings.analyticsConsent'), s.analyticsConsent, i18n.t('settings.analyticsConsentSub'))}

          <div class="legal-box">
            <strong>${i18n.t('settings.legalTitle')}</strong>
            <small>${i18n.t('settings.legalBody')}</small>
          </div>
        </div>

        <div class="btn-stack">
          ${resetSection}
          <button type="button" class="btn-secondary" data-action="close-modal">${i18n.t('common.back')}</button>
        </div>
      </div>
    `;
  }

  public handleClick(
    target: HTMLElement,
    save: SaveDataV1,
    i18n: I18nManager,
    callbacks: SettingsCallbacks,
  ): boolean {
    const langAttr = target.dataset.langSelect;
    if (langAttr === 'fa' || langAttr === 'en') {
      callbacks.onLanguageChange(langAttr);
      return true;
    }

    const settingKey = target.dataset.settingToggle;
    if (
      settingKey === 'sfxEnabled' ||
      settingKey === 'musicEnabled' ||
      settingKey === 'hapticsEnabled' ||
      settingKey === 'reducedMotion' ||
      settingKey === 'highContrastColorblind' ||
      settingKey === 'analyticsConsent'
    ) {
      callbacks.onToggleSetting(settingKey);
      return true;
    }

    const settingsAction = target.dataset.settingsAction;
    if (settingsAction === 'reset-arm') {
      this.resetArmed = true;
      this.render(save, i18n);
      return true;
    }
    if (settingsAction === 'reset-cancel') {
      this.resetArmed = false;
      this.render(save, i18n);
      return true;
    }
    if (settingsAction === 'reset-confirm') {
      this.resetArmed = false;
      callbacks.onResetConfirmed();
      return true;
    }

    return false;
  }
}
