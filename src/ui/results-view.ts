import type { SessionSnapshot } from '../core/simulation/session-controller';
import type { I18nManager } from '../i18n/i18n';

export class ResultsView {
  private readonly failTitle: HTMLElement;
  private readonly failSub: HTMLElement;
  private readonly btnAssist: HTMLButtonElement;
  private readonly clearTitle: HTMLElement;
  private readonly clearStars: HTMLElement;
  private readonly phantomBadge: HTMLElement;
  private readonly scoreLines: HTMLElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly endlessSummary: HTMLElement;

  constructor(root: ParentNode) {
    this.failTitle = root.querySelector<HTMLElement>('[data-fail-title]')!;
    this.failSub = root.querySelector<HTMLElement>('[data-fail-sub]')!;
    this.btnAssist = root.querySelector<HTMLButtonElement>('[data-action="activate-assist"]')!;
    this.clearTitle = root.querySelector<HTMLElement>('[data-clear-title]')!;
    this.clearStars = root.querySelector<HTMLElement>('[data-clear-stars]')!;
    this.phantomBadge = root.querySelector<HTMLElement>('[data-phantom-badge]')!;
    this.scoreLines = root.querySelector<HTMLElement>('[data-score-lines]')!;
    this.nextBtn = root.querySelector<HTMLButtonElement>('[data-action="next"]')!;
    this.endlessSummary = root.querySelector<HTMLElement>('[data-endless-summary]')!;
  }

  public renderFail(snap: SessionSnapshot, i18n: I18nManager): void {
    if (!snap.lastResult) return;
    this.failTitle.textContent = i18n.t(`fail.${snap.lastResult.status}`);
    this.failSub.textContent =
      Number.isFinite(snap.maxLives) && snap.livesRemaining <= 0
        ? i18n.t('fail.subNoLives')
        : i18n.t('fail.subDefault');
    this.btnAssist.classList.toggle('hidden', !snap.assistAvailable);
  }

  public renderEndlessChoice(loot: number, rooms: number, i18n: I18nManager): void {
    this.endlessSummary.textContent = i18n.t('endless.summary', { loot, rooms });
  }

  public renderClear(snap: SessionSnapshot, isVictory: boolean, i18n: I18nManager): void {
    const r = snap.lastResult;
    if (!r) return;
    const isFinal =
      isVictory || (snap.mode !== 'ENDLESS' && snap.levelIndex + 1 >= snap.totalLevels);
    this.clearTitle.textContent = i18n.t(isFinal ? 'clear.heistComplete' : 'clear.title');
    this.clearStars.textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
    this.phantomBadge.classList.toggle('hidden', !r.isPhantomRank);
    this.nextBtn.textContent = i18n.t(isFinal ? 'clear.playAgain' : 'clear.nextVault');

    const b = r.scoreBreakdown;
    this.scoreLines.innerHTML = `
      <span>${i18n.t('clear.baseVault')}</span><span class="val">+${i18n.formatNumber(b.base)}</span>
      <span>${i18n.t('clear.diamonds')}</span><span class="val">+${i18n.formatNumber(b.diamonds)}</span>
      <span>${i18n.t('clear.graze')}</span><span class="val">+${i18n.formatNumber(b.graze)}</span>
      <span>${i18n.t('clear.efficiency')}</span><span class="val">+${i18n.formatNumber(b.efficiency)}</span>
      <span>${i18n.t('clear.multipliers')}</span><span class="val">${i18n.formatNumber(b.fuseMultiplier)}x × ${i18n.formatNumber(b.noPeekMultiplier)}x</span>
      <span class="total-row">${i18n.t('clear.total')}</span><span class="val total-row">${i18n.formatNumber(b.total)}</span>
    `;
  }
}
