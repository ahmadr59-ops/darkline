import { ACHIEVEMENTS } from '../config/achievements.data';
import { COSMETICS, COSMETIC_VISUAL_META } from '../config/cosmetics.data';
import { computeMasteryRank } from '../core/progression/progression-engine';
import type { SaveDataV1, SessionGoal } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICONS } from './icons';
import { localizeRankTitle } from './rank-labels';

export class GearModalView {
  private readonly container: HTMLElement;
  private readonly gearRank: HTMLElement;
  private readonly gearList: HTMLElement;

  constructor(root: ParentNode) {
    this.container = root.querySelector<HTMLElement>('[data-screen="gear"]')!;
    this.gearRank = root.querySelector<HTMLElement>('[data-gear-rank]')!;
    this.gearList = root.querySelector<HTMLElement>('[data-gear-list]')!;
  }

  public render(
    activeTab: 'cosmetics' | 'trophies',
    saveData: SaveDataV1,
    sessionGoals: readonly SessionGoal[],
    i18n: I18nManager,
  ): void {
    const rank = computeMasteryRank(saveData.progression.xp);
    const rankTitle = localizeRankTitle(rank.title, i18n.getLocale());
    const pct = Math.max(4, Math.min(100, Math.round(rank.progress * 100)));

    this.gearRank.innerHTML = `
      <div class="rank-top">
        <span class="cyan">${i18n.t('menu.statsRank', { level: rank.level, title: rankTitle })}</span>
        <span class="gold">💎 ${i18n.formatNumber(saveData.progression.diamondsBalance)}</span>
      </div>
      <div class="xp-track"><div class="xp-fill" style="width:${pct}%"></div></div>
    `;

    const tabs = this.container.querySelectorAll<HTMLButtonElement>('[data-gear-tab]');
    for (const tab of tabs) {
      tab.classList.toggle('is-active', tab.dataset.gearTab === activeTab);
    }

    if (activeTab === 'cosmetics') {
      this.gearList.innerHTML = COSMETICS.map((item) => {
        const unlocked = saveData.cosmetics.unlockedIds.includes(item.id);
        const equipped =
          saveData.cosmetics.equippedTrailId === item.id ||
          saveData.cosmetics.equippedSkinId === item.id ||
          saveData.cosmetics.equippedThemeId === item.id;
        const meta = COSMETIC_VISUAL_META[item.id];

        const btnLabel = equipped
          ? i18n.t('gear.equipped')
          : unlocked
            ? i18n.t('gear.equip')
            : i18n.t('gear.buy', { price: item.priceDiamonds });

        return `
          <div class="list-item ${unlocked ? 'unlocked' : ''} ${equipped ? 'equipped' : ''}">
            <div class="item-meta">
              <span class="swatch-dual" style="background:linear-gradient(135deg, ${item.primaryColor} 45%, ${item.secondaryColor} 100%)"></span>
              <div>
                <strong>${i18n.t(`cosmetic.${item.id}`)}</strong>
                <small>${i18n.t(`gear.category.${item.category}`)}${meta ? ` · ${meta.finishLabel}` : ''}</small>
              </div>
            </div>
            <button type="button" class="btn-secondary toggle-pill ${equipped ? 'is-on' : ''}" ${
              equipped ? 'disabled' : ''
            } data-cosmetic-id="${item.id}">${btnLabel}</button>
          </div>
        `;
      }).join('');
    } else {
      const goalsHtml = sessionGoals
        .map((g) => {
          const gPct = Math.min(100, Math.round((g.progress / Math.max(1, g.target)) * 100));
          return `
            <div class="list-item ${g.claimed ? 'unlocked' : ''}">
              <div class="item-stretch">
                <div class="item-top-row">
                  <strong>${i18n.t(`goal.${g.id}`)}</strong>
                  <span class="cyan tabular">${i18n.formatNumber(g.progress)}/${i18n.formatNumber(g.target)}</span>
                </div>
                <small>${i18n.t('gear.goalSub', { reward: g.rewardDiamonds })}</small>
                <div class="mini-progress"><div class="mini-progress-fill" style="width:${gPct}%"></div></div>
              </div>
            </div>
          `;
        })
        .join('');

      const achHtml = ACHIEVEMENTS.map((a) => {
        const done = saveData.achievements[a.id] !== undefined;
        return `
          <div class="list-item ${done ? 'unlocked' : ''}">
            <div class="item-meta">
              <span class="ach-icon ${done ? 'done' : ''}">${done ? ICONS.trophy : ICONS.lock}</span>
              <div>
                <strong>${i18n.t(`ach.${a.id}.title`)}</strong>
                <small>${i18n.t(`ach.${a.id}.desc`)}</small>
              </div>
            </div>
            <span class="tabular ${done ? 'cyan' : 'muted'}">+${i18n.formatNumber(a.rewardDiamonds)} 💎</span>
          </div>
        `;
      }).join('');

      this.gearList.innerHTML = goalsHtml + achHtml;
    }
  }
}
