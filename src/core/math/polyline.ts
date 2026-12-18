import type { Vec2 } from '../types';
import { clamp, dist, lerpVec2 } from './vec2';

export function polylineLength(points: readonly Vec2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev && curr) {
      total += dist(prev, curr);
    }
  }
  return total;
}

export interface PolylineSampleAtDistance {
  readonly pos: Vec2;
  readonly progress: number;
  readonly segmentIndex: number;
}

/**
 * Samples a polyline at an exact arc-length distance [0..totalLength].
 */
export function samplePolylineAtDistance(
  points: readonly Vec2[],
  targetDist: number,
): PolylineSampleAtDistance {
  const first = points[0];
  if (!first) {
    return { pos: { x: 0, y: 0 }, progress: 0, segmentIndex: 0 };
  }
  if (points.length === 1) {
    return { pos: { x: first.x, y: first.y }, progress: 1, segmentIndex: 0 };
  }

  const totalLen = polylineLength(points);
  if (totalLen <= 1e-9) {
    return { pos: { x: first.x, y: first.y }, progress: 1, segmentIndex: 0 };
  }

  const clampedDist = clamp(targetDist, 0, totalLen);
  let accumulated = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const segLen = dist(a, b);
    if (accumulated + segLen >= clampedDist || i === points.length - 1) {
      const localT = segLen <= 1e-9 ? 1 : clamp((clampedDist - accumulated) / segLen, 0, 1);
      return {
        pos: lerpVec2(a, b, localT),
        progress: clamp(clampedDist / totalLen, 0, 1),
        segmentIndex: i - 1,
      };
    }
    accumulated += segLen;
  }

  const last = points[points.length - 1] ?? first;
  return {
    pos: { x: last.x, y: last.y },
    progress: 1,
    segmentIndex: points.length - 2,
  };
}

/**
 * Uniformly resamples a polyline by arc-length spacing while preserving endpoints.
 */
export function resamplePolyline(
  points: readonly Vec2[],
  spacing: number,
): Vec2[] {
  const first = points[0];
  if (!first) return [];
  if (points.length === 1 || spacing <= 0) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const totalLen = polylineLength(points);
  if (totalLen <= spacing) {
    const last = points[points.length - 1] ?? first;
    return [{ x: first.x, y: first.y }, { x: last.x, y: last.y }];
  }

  const steps = Math.max(2, Math.ceil(totalLen / spacing));
  const out: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = (i / steps) * totalLen;
    out.push(samplePolylineAtDistance(points, d).pos);
  }
  return out;
}
