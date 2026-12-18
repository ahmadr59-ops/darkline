import { BALANCE } from '../../config/balance.config';
import type { ActiveHazardState, HazardDefinition, Vec2 } from '../types';

/**
 * Evaluates a hazard's exact deterministic state at simulation time `timeSec`.
 * Patrol and Blink lasers keep advancing deterministically during blackout.
 */
export function evaluateHazardAtTime(
  hazard: HazardDefinition,
  timeSec: number,
  unlockedGroups?: ReadonlySet<string>,
): ActiveHazardState {
  const thickness = hazard.thickness ?? BALANCE.entities.defaultLaserThickness;
  const isUnlocked =
    hazard.linkGroupId !== undefined &&
    unlockedGroups !== undefined &&
    unlockedGroups.has(hazard.linkGroupId);

  switch (hazard.type) {
    case 'STATIC_LASER': {
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: !isUnlocked,
        a: hazard.a,
        b: hazard.b ?? hazard.a,
        thickness,
        linkGroupId: hazard.linkGroupId,
        unlocked: isUnlocked,
      };
    }

    case 'WALL_PILLAR': {
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: true,
        a: hazard.a,
        radius: hazard.radius ?? BALANCE.entities.defaultPillarRadius,
        thickness: 0,
      };
    }

    case 'PATROL_LASER': {
      const delta: Vec2 = hazard.patrolDelta ?? { x: 0, y: 0 };
      const speed = hazard.speed ?? 0.5;
      const phase = hazard.phaseOffset ?? 0;
      const wave =
        0.5 + 0.5 * Math.sin(2 * Math.PI * (timeSec * speed + phase) - Math.PI / 2);
      const offsetX = delta.x * wave;
      const offsetY = delta.y * wave;
      const baseB = hazard.b ?? hazard.a;
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: !isUnlocked,
        a: { x: hazard.a.x + offsetX, y: hazard.a.y + offsetY },
        b: { x: baseB.x + offsetX, y: baseB.y + offsetY },
        thickness,
        linkGroupId: hazard.linkGroupId,
        unlocked: isUnlocked,
      };
    }

    case 'BLINK_LASER': {
      const activeMs = hazard.activeMs ?? 1200;
      const inactiveMs = hazard.inactiveMs ?? 900;
      const periodMs = Math.max(1, activeMs + inactiveMs);
      const phaseMs = (hazard.phaseOffset ?? 0) * periodMs;
      const cycleMs = (((timeSec * 1000 + phaseMs) % periodMs) + periodMs) % periodMs;
      const rawActive = cycleMs < activeMs;
      const blinkProgress = rawActive
        ? cycleMs / Math.max(1, activeMs)
        : (cycleMs - activeMs) / Math.max(1, inactiveMs);
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: rawActive && !isUnlocked,
        a: hazard.a,
        b: hazard.b ?? hazard.a,
        thickness,
        blinkProgress,
        linkGroupId: hazard.linkGroupId,
        unlocked: isUnlocked,
      };
    }

    case 'LOCK_SWITCH': {
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: true,
        a: hazard.a,
        radius: hazard.radius ?? 20,
        thickness: 0,
        linkGroupId: hazard.linkGroupId,
        unlocked: isUnlocked,
      };
    }

    case 'ONE_WAY_PORTAL': {
      return {
        id: hazard.id,
        type: hazard.type,
        isActive: true,
        a: hazard.a,
        b: hazard.b ?? hazard.a,
        radius: hazard.radius ?? 22,
        thickness: 0,
      };
    }
  }
}
