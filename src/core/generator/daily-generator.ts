import { fnv1a32, seedFromDateString } from '../prng/hash';
import type { LevelDefinition } from '../types';
import { generateProceduralLevel } from './level-generator';

/**
 * Generates a deterministic 3-room Daily Vault shared globally for a UTC date (YYYY-MM-DD).
 * Every Daily room enforces at least one dynamic anti-screenshot hazard.
 */
export function generateDailyVault(utcDate: string): readonly LevelDefinition[] {
  const baseSeed = seedFromDateString(utcDate);
  const chapters = [2, 3, 6] as const;

  return chapters.map((chapter, idx) => {
    const roomSeed = fnv1a32(`${baseSeed}:daily:${idx}`);
    return generateProceduralLevel({
      id: `daily-${utcDate}-${idx + 1}`,
      chapter,
      indexInChapter: idx === 2 ? 5 : idx + 2,
      seed: roomSeed,
      forceDynamicHazard: true,
    });
  });
}
