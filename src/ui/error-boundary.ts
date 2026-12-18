import type { I18nManager } from '../i18n/i18n';

export type SystemBannerKind = 'offline' | 'storage' | 'recovered';

export class ErrorBoundaryView {
  private readonly bannerEl: HTMLElement;
  private isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
  private degradedStorage = false;
  private recoveredError = false;

  constructor(bannerEl: HTMLElement) {
    this.bannerEl = bannerEl;
  }

  public setOffline(offline: boolean): void {
    this.isOffline = offline;
  }

  public setDegradedStorage(degraded: boolean): void {
    this.degradedStorage = degraded;
  }

  public setRecoveredError(hasError: boolean): void {
    this.recoveredError = hasError;
  }

  public render(i18n: I18nManager): void {
    if (this.recoveredError) {
      this.bannerEl.className = 'system-banner danger';
      this.bannerEl.innerHTML = `
        <span>${i18n.t('system.errorRecovered')}</span>
        <div class="system-banner-actions">
          <button type="button" class="mini-btn" data-banner-action="dismiss">${i18n.t('common.continue')}</button>
          <button type="button" class="mini-btn" data-banner-action="reload">${i18n.t('common.reload')}</button>
        </div>
      `;
      return;
    }

    if (this.degradedStorage) {
      this.bannerEl.className = 'system-banner warn';
      this.bannerEl.innerHTML = `<span>${i18n.t('system.degradedStorage')}</span>`;
      return;
    }

    if (this.isOffline) {
      this.bannerEl.className = 'system-banner info';
      this.bannerEl.innerHTML = `<span>${i18n.t('system.offline')}</span>`;
      return;
    }

    this.bannerEl.className = 'system-banner hidden';
    this.bannerEl.innerHTML = '';
  }

  public handleClick(target: HTMLElement, i18n: I18nManager): boolean {
    const action = target.dataset.bannerAction;
    if (action === 'dismiss') {
      this.recoveredError = false;
      this.render(i18n);
      return true;
    }
    if (action === 'reload' && typeof window !== 'undefined') {
      window.location.reload();
      return true;
    }
    return false;
  }
}
