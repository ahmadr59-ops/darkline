import type { Vec2 } from '../types';

export function vec2(x: number, y: number): Vec2 {
  return { x, y };
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

export function lenSq(v: Vec2): number {
  return v.x * v.x + v.y * v.y;
}

export function len(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function distSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export interface PointSegmentProjection {
  readonly distance: number;
  readonly closest: Vec2;
  readonly t: number;
}

export function pointToSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): PointSegmentProjection {
  const abX = b.x - a.x;
  const abY = b.y - a.y;
  const abLenSq = abX * abX + abY * abY;

  if (abLenSq <= 1e-12) {
    return {
      distance: dist(p, a),
      closest: { x: a.x, y: a.y },
      t: 0,
    };
  }

  const apX = p.x - a.x;
  const apY = p.y - a.y;
  const rawT = (apX * abX + apY * abY) / abLenSq;
  const t = clamp(rawT, 0, 1);
  const closest = {
    x: a.x + abX * t,
    y: a.y + abY * t,
  };
  return {
    distance: dist(p, closest),
    closest,
    t,
  };
}
