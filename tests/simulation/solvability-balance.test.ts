import { describe, expect, it } from 'vitest';
import { CHAPTER_1_HANDCRAFTED } from '../../src/config/campaigns.data';
import { generateDailyVault } from '../../src/core/generator/daily-generator';
import { generateProceduralLevel, getCampaignLevels } from '../../src/core/generator/level-generator';
import { validateLevelSolvability } from '../../src/core/generator/solvability';
import { formatUtcDate } from '../../src/services/time.adapter';

describe('Monte Carlo Solvability & Balance Verification', () => {
  it('verifies all 10 handcrafted Chapter 1 rooms are solvable', () => {
    expect(CHAPTER_1_HANDCRAFTED).toHaveLength(10);
    for (const lvl of CHAPTER_1_HANDCRAFTED) {
      const report = validateLevelSolvability(lvl);
      expect(report.solvable, `Failed ${lvl.id}: ${report.reason ?? ''}`).toBe(true);
    }
  });

  it('verifies all 85 Campaign Vaults across Chapters 1-6 are solvable', () => {
    const campaign = getCampaignLevels();
    expect(campaign).toHaveLength(85);
    for (const lvl of campaign) {
      const report = validateLevelSolvability(lvl);
      expect(report.solvable, `Failed ${lvl.id}: ${report.reason ?? ''}`).toBe(true);
    }
  });

  it('passes 1,000 consecutive procedural seeds across Chapters 2-6 with 0% deadlocks', () => {
    let solved = 0;
    for (let i = 0; i < 1000; i++) {
      const chapter = 2 + (i % 5);
      const indexInChapter = (i % 15) + 1;
      const lvl = generateProceduralLevel({
        id: `mc-${i}`,
        chapter,
        indexInChapter,
        seed: (i + 1) * 2654435761,
      });
      const report = validateLevelSolvability(lvl);
      if (report.solvable) solved++;
    }
    expect(solved).toBe(1000);
  });

  it('verifies 365 consecutive UTC Daily Vaults (1,095 rooms) are solvable and anti-screenshot', () => {
    const baseMs = Date.UTC(2026, 0, 1);
    const dayMs = 86_400_000;
    let totalRooms = 0;

    for (let d = 0; d < 365; d++) {
      const dateStr = formatUtcDate(baseMs + d * dayMs);
      const dailyRooms = generateDailyVault(dateStr);
      expect(dailyRooms).toHaveLength(3);

      for (const room of dailyRooms) {
        totalRooms++;
        const hasDynamic = room.hazards.some(
          (h) => h.type === 'PATROL_LASER' || h.type === 'BLINK_LASER',
        );
        expect(hasDynamic, `Daily ${room.id} missing dynamic hazard`).toBe(true);
        const report = validateLevelSolvability(room);
        expect(report.solvable, `Daily ${room.id} unsolvable: ${report.reason ?? ''}`).toBe(true);
      }
    }

    expect(totalRooms).toBe(1095);
  });
});
