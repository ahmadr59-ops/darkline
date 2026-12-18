import { describe, expect, it } from 'vitest';
import { migrateSave } from '../../src/core/save/save-migrator';
import { createDefaultSave, wrapSaveEnvelope } from '../../src/core/save/save-schema';
import type { StorageBackend } from '../../src/services/interfaces';
import { InMemoryStorageBackend, SaveManager } from '../../src/services/storage.adapter';
import { LocalTimeService } from '../../src/services/time.adapter';

class FailingQuotaBackend implements StorageBackend {
  public getItem(): string | null {
    return null;
  }
  public setItem(): void {
    throw new Error('QuotaExceededError');
  }
  public removeItem(): void {
    // no-op
  }
}

describe('Crash-Proof SaveManager, Migration & Time Guard', () => {
  it('writes atomically with double buffering and checksum validation', () => {
    const backend = new InMemoryStorageBackend();
    const mgr = new SaveManager(backend, () => 1_700_000_000_000);
    const save = mgr.load();
    const updated = {
      ...save,
      progression: {
        ...save.progression,
        highestUnlockedRoomIndex: 7,
        diamondsBalance: 42,
      },
    };
    expect(mgr.save(updated)).toBe(true);
    expect(backend.getItem('darkline_save_tmp')).toBeNull();
    expect(backend.getItem('darkline_save_v1')).not.toBeNull();

    // Reload from fresh manager
    const mgr2 = new SaveManager(backend, () => 1_700_000_000_000);
    const loaded = mgr2.load();
    expect(loaded.progression.highestUnlockedRoomIndex).toBe(7);
    expect(loaded.progression.diamondsBalance).toBe(42);
  });

  it('recovers from backup if primary JSON or checksum is corrupted', () => {
    const backend = new InMemoryStorageBackend();
    const mgr = new SaveManager(backend, () => 1_700_000_000_000);
    const s1 = mgr.load();
    const s2 = {
      ...s1,
      progression: { ...s1.progression, diamondsBalance: 25 },
    };
    mgr.save(s2); // Now primary = s2, backup = s1
    const s3 = {
      ...s2,
      progression: { ...s2.progression, diamondsBalance: 99 },
    };
    mgr.save(s3); // Now primary = s3, backup = s2 (25 diamonds)

    // Corrupt primary completely
    backend.setItem('darkline_save_v1', '{broken-json');
    const recovered = mgr.load();
    expect(recovered.progression.diamondsBalance).toBe(25);
    expect(mgr.getLastLoadNotice()).toContain('backup');
  });

  it('heals individual corrupted fields without wiping valid progression', () => {
    const base = createDefaultSave(1_700_000_000_000);
    const envelope = wrapSaveEnvelope(
      {
        ...base,
        progression: {
          ...base.progression,
          highestUnlockedRoomIndex: 12,
          diamondsBalance: -500, // corrupted negative number
        },
      },
      1_700_000_000_000,
    );

    const res = migrateSave(envelope, 1_700_000_000_000);
    expect(res.checksumValid).toBe(false);
    expect(res.data.progression.highestUnlockedRoomIndex).toBe(12);
    expect(res.data.progression.diamondsBalance).toBe(0);
    expect(res.healedFields).toContain('progression.diamondsBalance');
  });

  it('migrates legacy v0 flat save format to SaveDataV1', () => {
    const legacyV0 = {
      playerId: 'legacy-player-1',
      unlockedRoom: 5,
      highScore: 14500,
      diamonds: 18,
    };
    const res = migrateSave(legacyV0, 1_700_000_000_000);
    expect(res.migratedFromVersion).toBe(0);
    expect(res.data.progression.highestUnlockedRoomIndex).toBe(5);
    expect(res.data.progression.totalScore).toBe(14500);
    expect(res.data.progression.diamondsBalance).toBe(18);
  });

  it('falls back gracefully to InMemory storage on QuotaExceededError', () => {
    const mgr = new SaveManager(new FailingQuotaBackend());
    const data = mgr.load();
    expect(mgr.isDegradedMode()).toBe(true);
    expect(data.progression.highestUnlockedRoomIndex).toBe(0);
  });

  it('protects Daily Streak with Streak Shields and blocks backward clock tampering', () => {
    const day0 = Date.UTC(2026, 11, 1);
    const dayMs = 86_400_000;
    const timeSvc = new LocalTimeService(() => day0);
    let daily = createDefaultSave(day0).daily;

    // Build 5-day streak -> earns 1 Streak Shield
    for (let d = 0; d < 5; d++) {
      const res = timeSvc.applyDailyCompletion(daily, day0 + d * dayMs);
      daily = res.nextDaily;
      if (d === 4) expect(res.shieldEarned).toBe(true);
    }
    expect(daily.currentStreak).toBe(5);
    expect(daily.streakShields).toBe(1);

    // Skip 1 day (complete on day 6 instead of day 5 -> gap=2 days) -> Shield saves streak!
    const shielded = timeSvc.applyDailyCompletion(daily, day0 + 6 * dayMs);
    expect(shielded.shieldUsed).toBe(true);
    expect(shielded.nextDaily.currentStreak).toBe(6);
    expect(shielded.nextDaily.streakShields).toBe(0);

    // Attempt backward clock tamper (-10 days) -> detected & ignored
    const tampered = timeSvc.applyDailyCompletion(shielded.nextDaily, day0 - 10 * dayMs);
    expect(tampered.clockTamperDetected).toBe(true);
    expect(tampered.nextDaily.currentStreak).toBe(6);
  });
});
