import { CHAPTER_META } from '../config/campaigns.data';
import type { LevelDefinition, SaveDataV1 } from '../core/types';
import type { I18nManager } from '../i18n/i18n';
import { ICONS } from './icons';

export class ChaptersModalView {
  private readonly chapterTabs: HTMLElement;
  private readonly chapterMood: HTMLElement;
  private readonly vaultGrid: HTMLElement;

  constructor(root: ParentNode) {
    this.chapterTabs = root.querySelector<HTMLElement>('[data-chapter-tabs]')!;
    this.chapterMood = root.querySelector<HTMLElement>('[data-chapter-mood]')!;
    this.vaultGrid = root.querySelector<HTMLElement>('[data-vault-grid]')!;
  }

  public render(
    selectedChapter: number,
    campaignLevels: readonly LevelDefinition[],
    saveData: SaveDataV1,
    i18n: I18nManager,
  ): void {
    this.chapterTabs.innerHTML = CHAPTER_META.map((c) => {
      const active = selectedChapter === c.chapter;
      return `
        <button
          type="button"
          class="chapter-tab ${active ? 'is-active' : ''}"
          style="--tab-accent: ${c.accentColor};"
          data-select-chapter="${c.chapter}"
        >${i18n.t('chapters.tab', { n: c.chapter })}</button>
      `;
    }).join('');

    const meta = CHAPTER_META.find((c) => c.chapter === selectedChapter);
    this.chapterMood.textContent = meta?.moodTag ?? '';
    this.chapterMood.style.color = meta?.accentColor ?? 'var(--text-muted)';

    const startIdx = CHAPTER_META.filter((c) => c.chapter < selectedChapter).reduce(
      (sum, c) => sum + c.roomCount,
      0,
    );
    const count = meta?.roomCount ?? 10;

    let cellsHtml = '';
    for (let i = 0; i < count; i++) {
      const globalIdx = startIdx + i;
      const lvl = campaignLevels[globalIdx];
      if (!lvl) continue;
      const unlocked = globalIdx <= saveData.progression.highestUnlockedRoomIndex;
      const rec = saveData.progression.roomRecords[lvl.id];
      const starsStr = rec && rec.stars > 0 ? '★'.repeat(rec.stars) : '☆☆☆';
      cellsHtml += `
        <button
          type="button"
          class="vault-cell ${unlocked ? '' : 'locked'} ${rec?.phantom ? 'phantom' : ''} ${lvl.isBoss ? 'boss' : ''}"
          ${unlocked ? '' : 'disabled'}
          data-launch-room="${globalIdx}"
        >
          <span class="vault-cell-num">${lvl.isBoss ? ICONS.crown : ''}${i18n.formatNumber(i + 1)}</span>
          <span class="vault-cell-stars">${unlocked ? starsStr : ICONS.lock}</span>
        </button>
      `;
    }
    this.vaultGrid.innerHTML = cellsHtml;
  }
}
