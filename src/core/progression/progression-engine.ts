import { COSMETICS } from '../../config/cosmetics.data';
import { createRng } from '../prng/mulberry32';
import type {
  MasteryRankInfo,
  PlayMode,
  SaveDataV1,
  SessionGoal,
  SimulationResult,
} from '../types';

const RANK_TITLES: readonly string[] = [
  'Initiate',
  'Lookout',
  'Pickpocket',
  'Runner',
  'Prowler',
  'Lockpick',
  'Infiltrator',
  'Shadow',
  'Nightblade',
  'Vault Breaker',
  'Ghost Hand',
  'Laser Dancer',
  'Specter',
  'Phantom Agent',
  'Cipher',
  'Wraith',
  'Eclipse',
  'Master Thief',
  'Apex Shadow',
  'Grand Phantom',
];

export function computeMasteryRank(xp: number): MasteryRankInfo {
  const safeXp = Math.max(0, xp);
  let level = 1;
  let threshold = 0;
  let step = 1200;

  while (level < RANK_TITLES.length && safeXp >= threshold + step) {
    threshold += step;
    level += 1;
    step = Math.round(step * 1.18);
  }

  const nextLevelXp = level >= RANK_TITLES.length ? threshold : threshold + step;
  const span = Math.max(1, nextLevelXp - threshold);
  const progress = level >= RANK_TITLES.length ? 1 : (safeXp - threshold) / span;

  return {
    level,
    title: RANK_TITLES[level - 1] ?? 'Initiate',
    currentXp: safeXp,
    nextLevelXp,
    progress: Math.max(0, Math.min(1, progress)),
  };
}

export function createSessionGoals(seed: number): SessionGoal[] {
  const rng = createRng(seed);
  const pool: readonly Omit<SessionGoal, 'progress' | 'claimed'>[] = [
    { id: 'goal-clear', type: 'CLEAR_ROOMS', label: 'Clear 3 Vaults', target: 3, rewardDiamonds: 6 },
    { id: 'goal-diamonds', type: 'COLLECT_DIAMONDS', label: 'Steal 4 Diamonds', target: 4, rewardDiamonds: 6 },
    { id: 'goal-graze', type: 'SCORE_GRAZE', label: 'Score 900 Graze Pts', target: 900, rewardDiamonds: 8 },
    { id: 'goal-phantom', type: 'PHANTOM_RANK', label: 'Earn 1 Phantom Rank', target: 1, rewardDiamonds: 10 },
  ];

  const chosen: SessionGoal[] = [];
  const used = new Set<string>();
  while (chosen.length < 3) {
    const pick = rng.pick(pool);
    if (used.has(pick.id)) continue;
    used.add(pick.id);
    chosen.push({ ...pick, progress: 0, claimed: false });
  }
  return chosen;
}

export function updateSessionGoals(
  goals: readonly SessionGoal[],
  result: SimulationResult,
): { goals: SessionGoal[]; bonusDiamonds: number; newlyClaimed: SessionGoal[] } {
  if (result.status !== 'CLEARED') {
    return { goals: [...goals], bonusDiamonds: 0, newlyClaimed: [] };
  }

  let bonusDiamonds = 0;
  const newlyClaimed: SessionGoal[] = [];

  const updated = goals.map((g) => {
    if (g.claimed) return g;
    let delta = 0;
    if (g.type === 'CLEAR_ROOMS') delta = 1;
    else if (g.type === 'COLLECT_DIAMONDS') delta = result.collectedDiamondIds.length;
    else if (g.type === 'SCORE_GRAZE') delta = result.scoreBreakdown.graze;
    else if (g.type === 'PHANTOM_RANK' && result.isPhantomRank) delta = 1;

    const nextProgress = Math.min(g.target, g.progress + delta);
    const completed = nextProgress >= g.target;
    if (completed) {
      bonusDiamonds += g.rewardDiamonds;
      const doneGoal: SessionGoal = { ...g, progress: nextProgress, claimed: true };
      newlyClaimed.push(doneGoal);
      return doneGoal;
    }
    return { ...g, progress: nextProgress };
  });

  return { goals: updated, bonusDiamonds, newlyClaimed };
}

export function countTotalCampaignStars(save: SaveDataV1): number {
  let total = 0;
  for (const [id, rec] of Object.entries(save.progression.roomRecords)) {
    if (id.startsWith('ch')) {
      total += rec.stars;
    }
  }
  return total;
}

export function evaluateAchievements(
  save: SaveDataV1,
  nowUtcMs: number,
): { unlockedIds: string[]; bonusDiamonds: number } {
  const existing = save.achievements;
  const newlyUnlocked: string[] = [];
  let bonusDiamonds = 0;

  const grant = (id: string, reward: number, condition: boolean): void => {
    if (existing[id] !== undefined || !condition) return;
    newlyUnlocked.push(id);
    bonusDiamonds += reward;
  };

  const totalStars = countTotalCampaignStars(save);
  const customCosmetics = save.cosmetics.unlockedIds.filter(
    (id) => id !== 'trail_cyan' && id !== 'skin_runner' && id !== 'theme_obsidian' && id !== 'theme_high_contrast',
  ).length;

  grant('first_blood', 5, save.stats.totalRoomsCleared >= 1);
  grant('no_peek_3', 10, save.stats.totalRoomsCleared >= 3 && save.stats.totalPeeksUsed === 0);
  grant('phantom_1', 10, save.stats.phantomGrazes >= 1);
  grant(
    'phantom_rank_1',
    15,
    Object.values(save.progression.roomRecords).some((r) => r.phantom),
  );
  grant('graze_streak_5', 25, save.stats.maxConsecutivePhantomGrazes >= 5);
  grant('ch1_clear', 20, save.progression.highestUnlockedRoomIndex >= 10);
  grant('ch2_clear', 25, save.progression.highestUnlockedRoomIndex >= 25);
  grant('ch3_clear', 30, save.progression.highestUnlockedRoomIndex >= 40);
  grant('ch4_clear', 35, save.progression.highestUnlockedRoomIndex >= 55);
  grant('ch5_clear', 40, save.progression.highestUnlockedRoomIndex >= 70);
  grant('ch6_clear', 60, save.progression.highestUnlockedRoomIndex >= 85);
  grant('daily_1', 15, save.stats.dailyCompletions >= 1);
  grant('daily_streak_5', 30, save.daily.bestStreak >= 5);
  grant('daily_streak_14', 60, save.daily.bestStreak >= 14);
  grant('endless_5', 20, save.progression.endlessBestRooms >= 5);
  grant('endless_15', 50, save.progression.endlessBestRooms >= 15);
  grant('graze_100', 25, save.stats.totalGrazes >= 100);
  grant('stars_50', 30, totalStars >= 50);
  grant('stars_150', 60, totalStars >= 150);
  grant('collector_3', 20, customCosmetics >= 3);

  // Also check if nowUtcMs is valid (kept to ensure pure timestamp passing)
  void nowUtcMs;

  return { unlockedIds: newlyUnlocked, bonusDiamonds };
}

export function applyRoomResultToSave(
  save: SaveDataV1,
  roomId: string,
  campaignRoomIndex: number,
  result: SimulationResult,
  mode: PlayMode,
  usedPeek: boolean,
  nowUtcMs: number,
): {
  nextSave: SaveDataV1;
  newlyUnlockedAchievements: string[];
  diamondsEarned: number;
} {
  const prevRec = save.progression.roomRecords[roomId] ?? {
    bestScore: 0,
    stars: 0,
    phantom: false,
    attempts: 0,
  };

  const isCleared = result.status === 'CLEARED';
  const phantomHits = result.grazeEvents.filter((g) => g.tier === 'PHANTOM').length;
  const nextConsecPhantom =
    phantomHits > 0
      ? save.stats.consecutivePhantomGrazes + phantomHits
      : isCleared
        ? save.stats.consecutivePhantomGrazes
        : 0;

  const diamondsEarned = isCleared ? result.collectedDiamondIds.length + (result.isPhantomRank ? 2 : 0) : 0;
  const xpEarned = isCleared ? Math.round(result.scoreBreakdown.total * 0.25) : 40;

  const nextRec = {
    bestScore: Math.max(prevRec.bestScore, result.scoreBreakdown.total),
    stars: Math.max(prevRec.stars, result.stars) as 0 | 1 | 2 | 3,
    phantom: prevRec.phantom || result.isPhantomRank,
    attempts: prevRec.attempts + 1,
  };

  const nextUnlockedRoomIdx =
    isCleared && mode === 'CAMPAIGN'
      ? Math.max(save.progression.highestUnlockedRoomIndex, campaignRoomIndex + 1)
      : save.progression.highestUnlockedRoomIndex;

  let draft: SaveDataV1 = {
    ...save,
    progression: {
      ...save.progression,
      highestUnlockedRoomIndex: nextUnlockedRoomIdx,
      totalScore: save.progression.totalScore + result.scoreBreakdown.total,
      diamondsBalance: save.progression.diamondsBalance + diamondsEarned,
      xp: save.progression.xp + xpEarned,
      roomRecords: {
        ...save.progression.roomRecords,
        [roomId]: nextRec,
      },
    },
    stats: {
      ...save.stats,
      totalRuns: save.stats.totalRuns + (isCleared ? 0 : 1),
      totalRoomsCleared: save.stats.totalRoomsCleared + (isCleared ? 1 : 0),
      totalGrazes: save.stats.totalGrazes + result.grazeEvents.length,
      phantomGrazes: save.stats.phantomGrazes + phantomHits,
      totalPeeksUsed: save.stats.totalPeeksUsed + (usedPeek ? 1 : 0),
      consecutivePhantomGrazes: nextConsecPhantom,
      maxConsecutivePhantomGrazes: Math.max(
        save.stats.maxConsecutivePhantomGrazes,
        nextConsecPhantom,
      ),
    },
    syncMeta: {
      ...save.syncMeta,
      revision: save.syncMeta.revision + 1,
    },
  };

  const ach = evaluateAchievements(draft, nowUtcMs);
  if (ach.unlockedIds.length > 0) {
    const nextAch = { ...draft.achievements };
    for (const id of ach.unlockedIds) {
      nextAch[id] = nowUtcMs;
    }
    draft = {
      ...draft,
      progression: {
        ...draft.progression,
        diamondsBalance: draft.progression.diamondsBalance + ach.bonusDiamonds,
      },
      achievements: nextAch,
    };
  }

  return {
    nextSave: draft,
    newlyUnlockedAchievements: ach.unlockedIds,
    diamondsEarned: diamondsEarned + ach.bonusDiamonds,
  };
}

export function purchaseOrEquipCosmetic(
  save: SaveDataV1,
  cosmeticId: string,
): { nextSave: SaveDataV1; success: boolean; reason?: string } {
  const item = COSMETICS.find((c) => c.id === cosmeticId);
  if (!item) {
    return { nextSave: save, success: false, reason: 'Item not found' };
  }

  const alreadyUnlocked = save.cosmetics.unlockedIds.includes(item.id);
  let diamonds = save.progression.diamondsBalance;
  const unlockedIds = [...save.cosmetics.unlockedIds];

  if (!alreadyUnlocked) {
    if (diamonds < item.priceDiamonds) {
      return { nextSave: save, success: false, reason: 'Not enough diamonds' };
    }
    diamonds -= item.priceDiamonds;
    unlockedIds.push(item.id);
  }

  const nextCosmetics = {
    ...save.cosmetics,
    unlockedIds,
    equippedTrailId: item.category === 'TRAIL' ? item.id : save.cosmetics.equippedTrailId,
    equippedSkinId: item.category === 'SKIN' ? item.id : save.cosmetics.equippedSkinId,
    equippedThemeId: item.category === 'THEME' ? item.id : save.cosmetics.equippedThemeId,
  };

  return {
    success: true,
    nextSave: {
      ...save,
      progression: {
        ...save.progression,
        diamondsBalance: diamonds,
      },
      cosmetics: nextCosmetics,
      syncMeta: {
        ...save.syncMeta,
        revision: save.syncMeta.revision + 1,
      },
    },
  };
}
