import { BALANCE } from '../../config/balance.config';
import type { GrazeTier, Vec2 } from '../types';
import { clamp, dist, lerpVec2, pointToSegment } from './vec2';

const EPS = 1e-9;

export interface SegmentIntersectionResult {
  readonly hit: boolean;
  readonly point?: Vec2;
  readonly tA?: number;
}

function onSegmentBoundingBox(p: Vec2, a: Vec2, b: Vec2): boolean {
  return (
    p.x >= Math.min(a.x, b.x) - EPS &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    p.y >= Math.min(a.y, b.y) - EPS &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

/**
 * Continuous swept segment-segment intersection test.
 * Prevents tunneling when moving at high playback speed across thin lasers.
 */
export function segmentsIntersect(
  a1: Vec2,
  a2: Vec2,
  b1: Vec2,
  b2: Vec2,
): SegmentIntersectionResult {
  const rX = a2.x - a1.x;
  const rY = a2.y - a1.y;
  const sX = b2.x - b1.x;
  const sY = b2.y - b1.y;

  const denom = rX * sY - rY * sX;
  const qmpX = b1.x - a1.x;
  const qmpY = b1.y - a1.y;
  const qmpCrossR = qmpX * rY - qmpY * rX;

  if (Math.abs(denom) <= EPS) {
    if (Math.abs(qmpCrossR) > EPS) {
      return { hit: false };
    }
    // Collinear case: project b1, b2 onto a1 -> a2
    const rLenSq = rX * rX + rY * rY;
    if (rLenSq <= EPS) {
      const hit = onSegmentBoundingBox(a1, b1, b2) && pointToSegment(a1, b1, b2).distance <= EPS;
      return hit ? { hit: true, point: a1, tA: 0 } : { hit: false };
    }
    const t0 = ((b1.x - a1.x) * rX + (b1.y - a1.y) * rY) / rLenSq;
    const t1 = ((b2.x - a1.x) * rX + (b2.y - a1.y) * rY) / rLenSq;
    const lo = Math.max(0, Math.min(t0, t1));
    const hi = Math.min(1, Math.max(t0, t1));
    if (lo <= hi + EPS) {
      const clampedT = clamp(lo, 0, 1);
      return {
        hit: true,
        point: lerpVec2(a1, a2, clampedT),
        tA: clampedT,
      };
    }
    return { hit: false };
  }

  const t = (qmpX * sY - qmpY * sX) / denom;
  const u = qmpCrossR / denom;

  if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
    const clampedT = clamp(t, 0, 1);
    return {
      hit: true,
      point: lerpVec2(a1, a2, clampedT),
      tA: clampedT,
    };
  }

  return { hit: false };
}

export interface SegmentDistanceResult {
  readonly distance: number;
  readonly closestOnA: Vec2;
  readonly closestOnB: Vec2;
  readonly tA: number;
}

/**
 * Computes exact minimum Euclidean distance between two line segments A (a1..a2) and B (b1..b2).
 */
export function segmentToSegmentMinDistance(
  a1: Vec2,
  a2: Vec2,
  b1: Vec2,
  b2: Vec2,
): SegmentDistanceResult {
  const inter = segmentsIntersect(a1, a2, b1, b2);
  if (inter.hit && inter.point !== undefined && inter.tA !== undefined) {
    return {
      distance: 0,
      closestOnA: inter.point,
      closestOnB: inter.point,
      tA: inter.tA,
    };
  }

  const pA1 = pointToSegment(a1, b1, b2);
  const pA2 = pointToSegment(a2, b1, b2);
  const pB1 = pointToSegment(b1, a1, a2);
  const pB2 = pointToSegment(b2, a1, a2);

  let best: SegmentDistanceResult = {
    distance: pA1.distance,
    closestOnA: a1,
    closestOnB: pA1.closest,
    tA: 0,
  };

  if (pA2.distance < best.distance) {
    best = {
      distance: pA2.distance,
      closestOnA: a2,
      closestOnB: pA2.closest,
      tA: 1,
    };
  }

  if (pB1.distance < best.distance) {
    best = {
      distance: pB1.distance,
      closestOnA: pB1.closest,
      closestOnB: b1,
      tA: pB1.t,
    };
  }

  if (pB2.distance < best.distance) {
    best = {
      distance: pB2.distance,
      closestOnA: pB2.closest,
      closestOnB: b2,
      tA: pB2.t,
    };
  }

  return best;
}

export interface SegmentCircleResult {
  readonly hit: boolean;
  readonly clearance: number;
  readonly closestPoint: Vec2;
  readonly t: number;
}

/**
 * Checks swept segment a..b against a circle (used for walls, diamonds, and exits).
 */
export function segmentToCircle(
  a: Vec2,
  b: Vec2,
  center: Vec2,
  radius: number,
): SegmentCircleResult {
  const proj = pointToSegment(center, a, b);
  const clearance = proj.distance - radius;
  return {
    hit: clearance <= 0,
    clearance,
    closestPoint: proj.closest,
    t: proj.t,
  };
}

/**
 * Classifies positive clearance outside a laser hit envelope into Graze tiers.
 * Returns null if colliding (clearance <= 0) or too far (> CLOSE maxClearance).
 */
export function classifyGraze(clearance: number): GrazeTier | null {
  if (clearance <= 0) {
    return null;
  }
  if (clearance <= BALANCE.graze.PHANTOM.maxClearance) {
    return 'PHANTOM';
  }
  if (clearance <= BALANCE.graze.RAZOR.maxClearance) {
    return 'RAZOR';
  }
  if (clearance <= BALANCE.graze.CLOSE.maxClearance) {
    return 'CLOSE';
  }
  return null;
}

export function pointInCircle(p: Vec2, center: Vec2, radius: number): boolean {
  return dist(p, center) <= radius;
}
