import type { SaveDataV1 } from '../types';
import {
  computePayloadChecksum,
  CURRENT_SAVE_SCHEMA_VERSION,
  sanitizeAndHealSave,
} from './save-schema';

export interface MigrationResult {
  readonly data: SaveDataV1;
  readonly migratedFromVersion: number;
  readonly checksumValid: boolean;
  readonly healedFields: readonly string[];
}

function migrateV0ToV1(rawV0: Record<string, unknown>, nowUtcMs: number): SaveDataV1 {
  // Legacy v0 might store flat fields like highScore, unlockedRoom, or diamonds
  const mapped: Record<string, unknown> = {
    playerId: rawV0.playerId,
    progression: {
      highestUnlockedRoomIndex: rawV0.unlockedRoom ?? rawV0.highestUnlockedRoomIndex ?? 0,
      totalScore: rawV0.highScore ?? rawV0.totalScore ?? 0,
      diamondsBalance: rawV0.diamonds ?? rawV0.diamondsBalance ?? 0,
      xp: rawV0.xp ?? 0,
      roomRecords: rawV0.roomRecords ?? {},
    },
    settings: rawV0.settings ?? {},
    daily: rawV0.daily ?? {},
    cosmetics: rawV0.cosmetics ?? {},
    achievements: rawV0.achievements ?? {},
    stats: rawV0.stats ?? {},
  };
  return sanitizeAndHealSave(mapped, nowUtcMs).data;
}

/**
 * Forward-only save migration chain (v0 -> v1 -> future versions) with checksum verification.
 */
export function migrateSave(rawParsed: unknown, nowUtcMs = Date.now()): MigrationResult {
  if (typeof rawParsed !== 'object' || rawParsed === null || Array.isArray(rawParsed)) {
    const healed = sanitizeAndHealSave({}, nowUtcMs);
    return {
      data: healed.data,
      migratedFromVersion: 0,
      checksumValid: false,
      healedFields: ['root'],
    };
  }

  const obj = rawParsed as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 0;

  if (version === 0) {
    const migrated = migrateV0ToV1(obj, nowUtcMs);
    return {
      data: migrated,
      migratedFromVersion: 0,
      checksumValid: true,
      healedFields: [],
    };
  }

  if (version === CURRENT_SAVE_SCHEMA_VERSION && obj.payload !== undefined) {
    const healed = sanitizeAndHealSave(obj.payload, nowUtcMs);
    const expectedChecksum = computePayloadChecksum(healed.data);
    const checksumValid =
      typeof obj.checksum === 'string' &&
      obj.checksum === expectedChecksum &&
      healed.healedFields.length === 0;

    return {
      data: healed.data,
      migratedFromVersion: 1,
      checksumValid,
      healedFields: healed.healedFields,
    };
  }

  // Fallback for unknown partial future/corrupt envelope
  const candidatePayload = obj.payload ?? obj;
  const healed = sanitizeAndHealSave(candidatePayload, nowUtcMs);
  return {
    data: healed.data,
    migratedFromVersion: version,
    checksumValid: false,
    healedFields: healed.healedFields,
  };
}
