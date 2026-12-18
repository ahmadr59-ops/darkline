import { findCosmeticById } from '../../config/cosmetics.data';
import { fnv1aHex } from '../prng/hash';
import type { RoomRecord, SaveDataV1, SaveEnvelope } from '../types';

export const CURRENT_SAVE_SCHEMA_VERSION = 1 as const;

export function createDefaultSave(nowUtcMs = Date.now()): SaveDataV1 {
  const anonId = `dl-${fnv1aHex(`anon:${nowUtcMs}:${Math.random()}`)}`;
  return {
    playerId: anonId,
    settings: {
      language: 'en',
      sfxEnabled: true,
      musicEnabled: true,
      hapticsEnabled: true,
      reducedMotion: false,
      highContrastColorblind: false,
      analyticsConsent: false,
    },
    progression: {
      highestUnlockedRoomIndex: 0,
      totalScore: 0,
      diamondsBalance: 0,
      xp: 0,
      roomRecords: {},
      endlessBestRooms: 0,
      endlessBestScore: 0,
    },
    daily: {
      lastPlayedUtcDate: null,
      completedUtcDates: [],
      currentStreak: 0,
      bestStreak: 0,
      streakShields: 0,
      maxObservedUtcMs: nowUtcMs,
    },
    cosmetics: {
      unlockedIds: ['trail_cyan', 'skin_runner', 'theme_obsidian', 'theme_high_contrast'],
      equippedTrailId: 'trail_cyan',
      equippedSkinId: 'skin_runner',
      equippedThemeId: 'theme_obsidian',
    },
    achievements: {},
    stats: {
      totalRuns: 0,
      totalRoomsCleared: 0,
      totalGrazes: 0,
      phantomGrazes: 0,
      totalPeeksUsed: 0,
      consecutivePhantomGrazes: 0,
      maxConsecutivePhantomGrazes: 0,
      dailyCompletions: 0,
    },
    syncMeta: {
      revision: 1,
      lastSyncedRevision: 0,
      lastSyncedAtUtc: null,
    },
  };
}

export function computePayloadChecksum(payload: SaveDataV1): string {
  return fnv1aHex(JSON.stringify(payload));
}

export function wrapSaveEnvelope(payload: SaveDataV1, nowUtcMs = Date.now()): SaveEnvelope {
  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    checksum: computePayloadChecksum(payload),
    savedAtUtc: nowUtcMs,
    payload,
  };
}

function asNonNegInt(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : fallback;
}

function asBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function asRecord(val: unknown): Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

/**
 * Per-field runtime validation & healing: corrupt individual fields fall back safely
 * without wiping valid progression data in other fields.
 */
export function sanitizeAndHealSave(
  raw: unknown,
  nowUtcMs = Date.now(),
): { data: SaveDataV1; healedFields: string[] } {
  const def = createDefaultSave(nowUtcMs);
  const root = asRecord(raw);
  const healed: string[] = [];

  const settingsRaw = asRecord(root.settings);
  const progRaw = asRecord(root.progression);
  const dailyRaw = asRecord(root.daily);
  const cosmRaw = asRecord(root.cosmetics);
  const achRaw = asRecord(root.achievements);
  const statsRaw = asRecord(root.stats);
  const syncRaw = asRecord(root.syncMeta);

  const playerId =
    typeof root.playerId === 'string' && root.playerId.length >= 3 && root.playerId.length <= 64
      ? root.playerId
      : (healed.push('playerId'), def.playerId);

  const language =
    settingsRaw.language === 'fa' || settingsRaw.language === 'en'
      ? settingsRaw.language
      : def.settings.language;

  // Heal room records individually
  const roomRecords: Record<string, RoomRecord> = {};
  const rawRecords = asRecord(progRaw.roomRecords);
  for (const [k, v] of Object.entries(rawRecords)) {
    const rec = asRecord(v);
    const starsRaw = rec.stars;
    const stars: 0 | 1 | 2 | 3 =
      starsRaw === 0 || starsRaw === 1 || starsRaw === 2 || starsRaw === 3
        ? starsRaw
        : (healed.push(`roomRecords.${k}.stars`), 0);
    roomRecords[k] = {
      bestScore: asNonNegInt(rec.bestScore, 0),
      stars,
      phantom: asBool(rec.phantom, false),
      attempts: asNonNegInt(rec.attempts, 1),
    };
  }

  // Heal cosmetics
  const unlockedSet = new Set<string>(def.cosmetics.unlockedIds);
  if (Array.isArray(cosmRaw.unlockedIds)) {
    for (const id of cosmRaw.unlockedIds) {
      if (typeof id === 'string' && findCosmeticById(id)) {
        unlockedSet.add(id);
      }
    }
  }
  const equippedTrailId =
    typeof cosmRaw.equippedTrailId === 'string' && unlockedSet.has(cosmRaw.equippedTrailId)
      ? cosmRaw.equippedTrailId
      : def.cosmetics.equippedTrailId;
  const equippedSkinId =
    typeof cosmRaw.equippedSkinId === 'string' && unlockedSet.has(cosmRaw.equippedSkinId)
      ? cosmRaw.equippedSkinId
      : def.cosmetics.equippedSkinId;
  const equippedThemeId =
    typeof cosmRaw.equippedThemeId === 'string' && unlockedSet.has(cosmRaw.equippedThemeId)
      ? cosmRaw.equippedThemeId
      : def.cosmetics.equippedThemeId;

  // Heal achievements
  const achievements: Record<string, number> = {};
  for (const [k, v] of Object.entries(achRaw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      achievements[k] = v;
    }
  }

  // Heal daily dates
  const completedUtcDates = Array.isArray(dailyRaw.completedUtcDates)
    ? dailyRaw.completedUtcDates
        .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(-60)
    : [];

  const highestUnlocked = asNonNegInt(progRaw.highestUnlockedRoomIndex, 0);
  if (
    progRaw.highestUnlockedRoomIndex !== undefined &&
    progRaw.highestUnlockedRoomIndex !== highestUnlocked
  ) {
    healed.push('progression.highestUnlockedRoomIndex');
  }

  const diamondsBalance = asNonNegInt(progRaw.diamondsBalance, 0);
  if (progRaw.diamondsBalance !== undefined && progRaw.diamondsBalance !== diamondsBalance) {
    healed.push('progression.diamondsBalance');
  }

  const data: SaveDataV1 = {
    playerId,
    settings: {
      language,
      sfxEnabled: asBool(settingsRaw.sfxEnabled, def.settings.sfxEnabled),
      musicEnabled: asBool(settingsRaw.musicEnabled, def.settings.musicEnabled),
      hapticsEnabled: asBool(settingsRaw.hapticsEnabled, def.settings.hapticsEnabled),
      reducedMotion: asBool(settingsRaw.reducedMotion, def.settings.reducedMotion),
      highContrastColorblind: asBool(
        settingsRaw.highContrastColorblind,
        def.settings.highContrastColorblind,
      ),
      analyticsConsent: asBool(
        settingsRaw.analyticsConsent,
        def.settings.analyticsConsent,
      ),
    },
    progression: {
      highestUnlockedRoomIndex: Math.min(85, highestUnlocked),
      totalScore: asNonNegInt(progRaw.totalScore, 0),
      diamondsBalance,
      xp: asNonNegInt(progRaw.xp, 0),
      roomRecords,
      endlessBestRooms: asNonNegInt(progRaw.endlessBestRooms, 0),
      endlessBestScore: asNonNegInt(progRaw.endlessBestScore, 0),
    },
    daily: {
      lastPlayedUtcDate:
        typeof dailyRaw.lastPlayedUtcDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(dailyRaw.lastPlayedUtcDate)
          ? dailyRaw.lastPlayedUtcDate
          : null,
      completedUtcDates,
      currentStreak: asNonNegInt(dailyRaw.currentStreak, 0),
      bestStreak: asNonNegInt(dailyRaw.bestStreak, 0),
      streakShields: Math.min(2, asNonNegInt(dailyRaw.streakShields, 0)),
      maxObservedUtcMs: asNonNegInt(dailyRaw.maxObservedUtcMs, nowUtcMs),
    },
    cosmetics: {
      unlockedIds: Array.from(unlockedSet),
      equippedTrailId,
      equippedSkinId,
      equippedThemeId,
    },
    achievements,
    stats: {
      totalRuns: asNonNegInt(statsRaw.totalRuns, 0),
      totalRoomsCleared: asNonNegInt(statsRaw.totalRoomsCleared, 0),
      totalGrazes: asNonNegInt(statsRaw.totalGrazes, 0),
      phantomGrazes: asNonNegInt(statsRaw.phantomGrazes, 0),
      totalPeeksUsed: asNonNegInt(statsRaw.totalPeeksUsed, 0),
      consecutivePhantomGrazes: asNonNegInt(statsRaw.consecutivePhantomGrazes, 0),
      maxConsecutivePhantomGrazes: asNonNegInt(statsRaw.maxConsecutivePhantomGrazes, 0),
      dailyCompletions: asNonNegInt(statsRaw.dailyCompletions, 0),
    },
    syncMeta: {
      revision: Math.max(1, asNonNegInt(syncRaw.revision, 1)),
      lastSyncedRevision: asNonNegInt(syncRaw.lastSyncedRevision, 0),
      lastSyncedAtUtc:
        typeof syncRaw.lastSyncedAtUtc === 'number' && Number.isFinite(syncRaw.lastSyncedAtUtc)
          ? syncRaw.lastSyncedAtUtc
          : null,
    },
  };

  return { data, healedFields: healed };
}
