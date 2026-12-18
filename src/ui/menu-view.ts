import {
  computeMasteryRank,
  countTotalCampaignStars,
} from '../core/progression/progression-engine';
import type { SaveDataV1 } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICONS } from './icons';
import { localizeRankTitle } from './rank-labels';

export class MenuView {
  private readonly menuStats: HTMLElement;
  private readonly btnDaily: HTMLButtonElement;
  private readonly btnEndless: HTMLButtonElement;

  constructor(root: ParentNode) {
    this.menuStats = root.querySelector<HTMLElement>('[data-menu-stats]')!;
    this.btnDaily = root.querySelector<HTMLButtonElement>('[data-action="play-daily"]')!;
    this.btnEndless = root.querySelector<HTMLButtonElement>('[data-action="play-endless"]')!;
  }

  public render(saveData: SaveDataV1, todayUtc: string, i18n: I18nManager): void {
    const rank = computeMasteryRank(saveData.progression.xp);
    const rankTitle = localizeRankTitle(rank.title, i18n.getLocale());
    const stars = countTotalCampaignStars(saveData);
    const dailyDone = saveData.daily.completedUtcDates.includes(todayUtc);
    const endlessUnlocked = saveData.progression.highestUnlockedRoomIndex >= 10;

    // Preserves '💎 <balance>' text required by E2E Test #5
    this.menuStats.innerHTML = `
      <span class="stat-chip cyan">${i18n.t('menu.statsRank', { level: rank.level, title: rankTitle })}</span>
      <span class="stat-chip">★ ${i18n.formatNumber(stars)}</span>
      <span class="stat-chip gold">💎 ${i18n.formatNumber(saveData.progression.diamondsBalance)}</span>
      <span class="stat-chip">${ICONS.flame} ${i18n.formatNumber(saveData.daily.currentStreak)} · ${ICONS.shield} ${i18n.formatNumber(saveData.daily.streakShields)}</span>
    `;

    this.btnDaily.innerHTML = `${ICONS.calendar}<span>${i18n.t(
      dailyDone ? 'menu.dailyVaultDone' : 'menu.dailyVault',
      { date: todayUtc },
    )}</span>`;

    this.btnEndless.disabled = !endlessUnlocked;
    this.btnEndless.innerHTML = `${ICONS.infinity}<span>${
      endlessUnlocked
        ? i18n.t('menu.endless', { best: saveData.progression.endlessBestRooms })
        : i18n.t('menu.endlessLocked', {
            progress: Math.min(10, saveData.progression.highestUnlockedRoomIndex),
          })
    }</span>`;
  }
}
