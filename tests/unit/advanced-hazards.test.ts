import { describe, expect, it } from 'vitest';
import { simulatePathExecution } from '../../src/core/simulation/path-runner';
import { SessionController } from '../../src/core/simulation/session-controller';
import type { LevelDefinition } from '../../src/core/types';

describe('Advanced Hazards (BLINK_LASER, LOCK_SWITCH, ONE_WAY_PORTAL)', () => {
  it('allows safe crossing during BLINK_LASER inactive window and fails when active', () => {
    const blinkLevel: LevelDefinition = {
      id: 'blink-test',
      schemaVersion: 1,
      chapter: 3,
      indexInChapter: 1,
      spawn: { x: 200, y: 600 },
      exit: { x: 200, y: 100 },
      exitRadius: 30,
      fuseDurationMs: 5000,
      hazards: [
        {
          id: 'blink-1',
          type: 'BLINK_LASER',
          a: { x: 40, y: 350 },
          b: { x: 360, y: 350 },
          activeMs: 1000,
          inactiveMs: 1000,
          phaseOffset: 0,
          thickness: 6,
        },
      ],
      diamonds: [],
    };

    // Crossing y=350 happens at ~0.463s.
    // Start at t=0.0s -> arrives at 0.463s (inside active 0..1000ms) -> HIT_LASER
    const hit = simulatePathExecution(
      blinkLevel,
      [blinkLevel.spawn, blinkLevel.exit],
      { fuseMultiplier: 1.5, usedPeek: false, startHazardTimeSec: 0 },
    );
    expect(hit.status).toBe('HIT_LASER');

    // Start at t=1.0s -> arrives at 1.463s (inside inactive 1000..2000ms) -> CLEARED
    const cleared = simulatePathExecution(
      blinkLevel,
      [blinkLevel.spawn, blinkLevel.exit],
      { fuseMultiplier: 1.5, usedPeek: false, startHazardTimeSec: 1.0 },
    );
    expect(cleared.status).toBe('CLEARED');
  });

  it('unlocks linked laser barrier only when LOCK_SWITCH is stepped on first', () => {
    const switchLevel: LevelDefinition = {
      id: 'switch-test',
      schemaVersion: 1,
      chapter: 4,
      indexInChapter: 1,
      spawn: { x: 200, y: 600 },
      exit: { x: 200, y: 100 },
      exitRadius: 30,
      fuseDurationMs: 5000,
      hazards: [
        {
          id: 'barrier',
          type: 'STATIC_LASER',
          a: { x: 24, y: 220 },
          b: { x: 376, y: 220 },
          thickness: 6,
          linkGroupId: 'gate-1',
        },
        {
          id: 'sw',
          type: 'LOCK_SWITCH',
          a: { x: 100, y: 400 },
          radius: 22,
          linkGroupId: 'gate-1',
        },
      ],
      diamonds: [],
    };

    // Direct without switch hits barrier
    const fail = simulatePathExecution(
      switchLevel,
      [switchLevel.spawn, switchLevel.exit],
      { fuseMultiplier: 1.5, usedPeek: false },
    );
    expect(fail.status).toBe('HIT_LASER');
    expect(fail.failHazardId).toBe('barrier');

    // Via switch unlocks barrier and clears
    const pass = simulatePathExecution(
      switchLevel,
      [switchLevel.spawn, { x: 100, y: 400 }, switchLevel.exit],
      { fuseMultiplier: 1.5, usedPeek: false },
    );
    expect(pass.status).toBe('CLEARED');
    expect(pass.unlockedGroups).toContain('gate-1');
  });

  it('warps instantaneously across ONE_WAY_PORTAL without colliding with sealed central laser', () => {
    const portalLevel: LevelDefinition = {
      id: 'portal-test',
      schemaVersion: 1,
      chapter: 5,
      indexInChapter: 1,
      spawn: { x: 200, y: 600 },
      exit: { x: 200, y: 100 },
      exitRadius: 30,
      fuseDurationMs: 5000,
      hazards: [
        {
          id: 'seal',
          type: 'STATIC_LASER',
          a: { x: 24, y: 350 },
          b: { x: 376, y: 350 },
          thickness: 6,
        },
        {
          id: 'portal-1',
          type: 'ONE_WAY_PORTAL',
          a: { x: 120, y: 460 },
          b: { x: 280, y: 240 },
          radius: 24,
        },
      ],
      diamonds: [],
    };

    const controller = new SessionController([portalLevel]);
    controller.startRun();
    expect(controller.handlePointerDown({ x: 200, y: 600 })).toBe(true);
    controller.handlePointerMove({ x: 160, y: 530 });
    controller.handlePointerMove({ x: 120, y: 460 }); // enters portal.a -> offset shifts by (+160, -220)
    // Now move raw finger slightly toward exit relative to shifted offset:
    // shifted pos = pointer + (160, -220), so pointer (120, 320) -> shifted (280, 100) = exit?
    // Wait: exit is (200, 100), so pointer (40, 320) -> shifted (200, 100)
    controller.handlePointerMove({ x: 80, y: 390 });
    controller.handlePointerMove({ x: 40, y: 320 });

    expect(controller.getState()).toBe('PLAYBACK');
    for (let i = 0; i < 600; i++) {
      controller.stepFixed(1 / 120);
      if (controller.getState() !== 'PLAYBACK') break;
    }

    expect(controller.getState()).toBe('ROOM_CLEAR');
    const res = controller.getSnapshot().lastResult;
    expect(res?.status).toBe('CLEARED');
    expect(res?.usedPortalIds).toContain('portal-1');
  });
});
