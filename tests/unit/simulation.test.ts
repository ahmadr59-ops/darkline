import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance.config';
import { ONBOARDING_LEVELS } from '../../src/config/onboarding.levels';
import { simulatePathExecution } from '../../src/core/simulation/path-runner';
import { SessionController } from '../../src/core/simulation/session-controller';
import type { LevelDefinition } from '../../src/core/types';

describe('Headless Simulation & SessionController', () => {
  it('clears Room 1 cleanly on onboarding arc with no-peek bonus', () => {
    const room1 = ONBOARDING_LEVELS[0];
    expect(room1).toBeDefined();
    if (!room1 || !room1.onboardingGuidePath) return;

    const result = simulatePathExecution(room1, room1.onboardingGuidePath, {
      fuseMultiplier: 1.8,
      usedPeek: false,
    });

    expect(result.status).toBe('CLEARED');
    expect(result.scoreBreakdown.noPeekMultiplier).toBe(BALANCE.fuseAndPeek.noPeekMultiplier);
    expect(result.scoreBreakdown.total).toBeGreaterThan(2000);
    expect(result.stars).toBe(3);
  });

  it('detects direct laser collision at exact intersection point', () => {
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1) return;

    const result = simulatePathExecution(
      room1,
      [room1.spawn, room1.exit],
      { fuseMultiplier: 1.5, usedPeek: false },
    );

    expect(result.status).toBe('HIT_LASER');
    expect(result.failHazardId).toBe('h-01-laser');
    expect(result.failPoint?.x).toBeCloseTo(200, 1);
    expect(result.failPoint?.y).toBeCloseTo(350 + 3 + BALANCE.entities.thiefHitRadius, 0);
  });

  it('awards PHANTOM Graze exactly once per laser without double counting', () => {
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1) return;
    // Laser ends at x=290, thickness=6 (half=3), thiefHitRadius=4 => hit envelope radius = 7
    // Passing at x=300 gives clearance = 3.0px => PHANTOM (<= 6)
    const path = [
      room1.spawn,
      { x: 300, y: 450 },
      { x: 300, y: 350 },
      { x: 300, y: 250 },
      room1.exit,
    ];

    const result = simulatePathExecution(room1, path, {
      fuseMultiplier: 1.5,
      usedPeek: false,
    });

    expect(result.status).toBe('CLEARED');
    expect(result.grazeEvents).toHaveLength(1);
    expect(result.grazeEvents[0]?.tier).toBe('PHANTOM');
    expect(result.isPhantomRank).toBe(true);
  });

  it('collects diamonds in Room 2 and rewards 3 stars with graze', () => {
    const room2 = ONBOARDING_LEVELS[1];
    if (!room2) return;

    const path = [
      room2.spawn,
      { x: 274, y: 500 },
      { x: 274, y: 460 }, // Diamond 1 & close to laser tip x=255
      { x: 200, y: 355 },
      { x: 126, y: 250 }, // Diamond 2 & close to laser tip x=145
      room2.exit,
    ];

    const result = simulatePathExecution(room2, path, {
      fuseMultiplier: 1.6,
      usedPeek: false,
    });

    expect(result.status).toBe('CLEARED');
    expect(result.collectedDiamondIds).toHaveLength(2);
    expect(result.grazeEvents.length).toBeGreaterThanOrEqual(2);
    expect(result.stars).toBe(3);
  });

  it('fails with HIT_WALL when path crosses Room 3 pillar', () => {
    const room3 = ONBOARDING_LEVELS[2];
    if (!room3) return;

    const result = simulatePathExecution(
      room3,
      [room3.spawn, { x: 265, y: 470 }, { x: 200, y: 355 }, room3.exit],
      { fuseMultiplier: 1.4, usedPeek: false },
    );

    expect(result.status).toBe('HIT_WALL');
    expect(result.failHazardId).toBe('h-03-pillar');
  });

  it('returns INCOMPLETE_PATH if path stops short of exit', () => {
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1) return;

    const result = simulatePathExecution(
      room1,
      [room1.spawn, { x: 330, y: 450 }, { x: 330, y: 300 }],
      { fuseMultiplier: 1.5, usedPeek: false },
    );

    expect(result.status).toBe('INCOMPLETE_PATH');
  });

  it('evaluates PATROL_LASER deterministically over simulation time', () => {
    const patrolRoom: LevelDefinition = {
      id: 'patrol-test',
      schemaVersion: 1,
      chapter: 2,
      indexInChapter: 1,
      spawn: { x: 200, y: 600 },
      exit: { x: 200, y: 100 },
      exitRadius: 30,
      fuseDurationMs: 5000,
      hazards: [
        {
          id: 'patrol-1',
          type: 'PATROL_LASER',
          a: { x: 50, y: 350 },
          b: { x: 180, y: 350 },
          patrolDelta: { x: 140, y: 0 },
          speed: 0.5,
          phaseOffset: 0,
          thickness: 6,
        },
      ],
      diamonds: [],
    };

    // Straight path x=200 reaches y=350 at ~0.463s (250px / 540px/s).
    // With speed=0.5 (period=2.0s), wave=0 (x=50..180, open) at t=2.0s and wave=1 (x=190..320, blocked) at t=1.0s.
    const openRun = simulatePathExecution(
      patrolRoom,
      [patrolRoom.spawn, patrolRoom.exit],
      { fuseMultiplier: 1.5, usedPeek: false, startHazardTimeSec: 1.54 },
    );
    expect(openRun.status).toBe('CLEARED');

    const blockedRun = simulatePathExecution(
      patrolRoom,
      [patrolRoom.spawn, patrolRoom.exit],
      { fuseMultiplier: 1.5, usedPeek: false, startHazardTimeSec: 0.54 },
    );
    expect(blockedRun.status).toBe('HIT_LASER');
  });

  it('handles SessionController Peek lifecycle, accidental tap cancellation, and zero-charge drop', () => {
    const controller = new SessionController(ONBOARDING_LEVELS);
    controller.startRun();
    expect(controller.getState()).toBe('SCAN');

    // Step fuse down slightly
    controller.stepFixed(1.0);
    expect(controller.getSnapshot().fuseMultiplier).toBeLessThan(2.0);

    // Accidental tap (<10px) should revert cleanly to SCAN without spending Flash Charge
    expect(controller.handlePointerDown({ x: 200, y: 600 })).toBe(true);
    expect(controller.getState()).toBe('BLACKOUT_DRAW');
    controller.handlePointerUp();
    expect(controller.getState()).toBe('SCAN');
    expect(controller.getSnapshot().flashCharges).toBe(BALANCE.fuseAndPeek.flashChargesPerRun);

    // Start real stroke, lift mid-room -> enters PEEK_FLASH and spends 1 Flash Charge
    controller.handlePointerDown({ x: 200, y: 600 });
    controller.handlePointerMove({ x: 280, y: 500 });
    controller.handlePointerMove({ x: 325, y: 420 });
    controller.handlePointerUp();

    expect(controller.getState()).toBe('PEEK_FLASH');
    expect(controller.getSnapshot().flashCharges).toBe(BALANCE.fuseAndPeek.flashChargesPerRun - 1);
    expect(controller.getSnapshot().usedPeekInRoom).toBe(true);
    expect(controller.getSnapshot().peekFlashActive).toBe(true);

    // Advance peek timer past 800ms
    for (let i = 0; i < 120; i++) {
      controller.stepFixed(1 / 120);
    }
    expect(controller.getSnapshot().peekFlashActive).toBe(false);

    // Resume from anchor
    expect(controller.handlePointerDown({ x: 325, y: 420 })).toBe(true);
    expect(controller.getState()).toBe('BLACKOUT_DRAW');

    // Spend 2nd charge
    controller.handlePointerMove({ x: 325, y: 300 });
    controller.handlePointerUp();
    expect(controller.getState()).toBe('PEEK_FLASH');
    expect(controller.getSnapshot().flashCharges).toBe(0);

    // Resume again and lift with 0 charges -> immediate PLAYBACK -> INCOMPLETE_PATH
    expect(controller.handlePointerDown({ x: 325, y: 300 })).toBe(true);
    controller.handlePointerMove({ x: 325, y: 250 });
    controller.handlePointerUp();
    expect(controller.getState()).toBe('PLAYBACK');

    for (let i = 0; i < 600; i++) {
      controller.stepFixed(1 / 120);
      if (controller.getState() !== 'PLAYBACK') break;
    }
    expect(controller.getState()).toBe('RUN_FAILED');
    expect(controller.getSnapshot().lastResult?.status).toBe('INCOMPLETE_PATH');

    // Retry resets flash charges and state
    controller.retryCurrentRoom();
    expect(controller.getState()).toBe('SCAN');
    expect(controller.getSnapshot().flashCharges).toBe(BALANCE.fuseAndPeek.flashChargesPerRun);
  });
});
