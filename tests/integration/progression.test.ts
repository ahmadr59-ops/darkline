import { describe, expect, it } from 'vitest';
import { ONBOARDING_LEVELS } from '../../src/config/onboarding.levels';
import { generateDailyVault } from '../../src/core/generator/daily-generator';
import {
  applyRoomResultToSave,
  computeMasteryRank,
  createSessionGoals,
  purchaseOrEquipCosmetic,
  updateSessionGoals,
} from '../../src/core/progression/progression-engine';
import { SessionController } from '../../src/core/simulation/session-controller';
import { InMemoryStorageBackend, SaveManager } from '../../src/services/storage.adapter';
import { LocalTimeService } from '../../src/services/time.adapter';

describe('Integration: Progression, Daily, Cosmetics & Persistence', () => {
  it('completes a room, updates SaveManager, unlocks achievements, updates goals, and buys a cosmetic', () => {
    const now = Date.UTC(2026, 11, 17);
    const backend = new InMemoryStorageBackend();
    const saveMgr = new SaveManager(backend, () => now);
    const timeSvc = new LocalTimeService(() => now);
    let save = saveMgr.load();
    let goals = createSessionGoals(42);

    const session = new SessionController(ONBOARDING_LEVELS, {
      onSimulationComplete: (res) => {
        const snap = session.getSnapshot();
        const applied = applyRoomResultToSave(
          save,
          snap.level.id,
          snap.levelIndex,
          res,
          snap.mode,
          snap.usedPeekInRoom,
          now,
        );
        save = applied.nextSave;
        const gRes = updateSessionGoals(goals, res);
        goals = gRes.goals;
      },
    });

    session.startRun(0);
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1 || !room1.onboardingGuidePath) throw new Error('Missing Room 1');

    session.handlePointerDown(room1.spawn);
    for (const pt of room1.onboardingGuidePath.slice(1)) {
      session.handlePointerMove(pt);
    }
    expect(session.getState()).toBe('PLAYBACK');

    for (let i = 0; i < 600; i++) {
      session.stepFixed(1 / 120);
      if (session.getState() !== 'PLAYBACK') break;
    }

    expect(session.getState()).toBe('ROOM_CLEAR');
    expect(save.progression.highestUnlockedRoomIndex).toBe(1);
    expect(save.achievements.first_blood).toBe(now);
    expect(save.progression.diamondsBalance).toBeGreaterThanOrEqual(5);

    // Give enough diamonds for Gold Trail (15) and buy/equip it
    save = {
      ...save,
      progression: { ...save.progression, diamondsBalance: 20 },
    };
    const buy = purchaseOrEquipCosmetic(save, 'trail_gold');
    expect(buy.success).toBe(true);
    save = buy.nextSave;
    expect(save.progression.diamondsBalance).toBe(5);
    expect(save.cosmetics.equippedTrailId).toBe('trail_gold');

    // Daily completion persistence
    const dailyRooms = generateDailyVault(timeSvc.getTodayUtcDate());
    expect(dailyRooms).toHaveLength(3);
    const dailyRes = timeSvc.applyDailyCompletion(save.daily, now);
    save = { ...save, daily: dailyRes.nextDaily };
    expect(saveMgr.save(save)).toBe(true);

    const reloaded = new SaveManager(backend, () => now).load();
    expect(reloaded.cosmetics.equippedTrailId).toBe('trail_gold');
    expect(reloaded.daily.currentStreak).toBe(1);
    expect(computeMasteryRank(reloaded.progression.xp).level).toBeGreaterThanOrEqual(1);
  });
});
