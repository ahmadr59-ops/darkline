import { BALANCE } from '../../config/balance.config';
import { pointToSegment, clamp } from '../math/vec2';
import type { ChallengeParams, Vec2 } from '../types';

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MAX_GHOST_STRING_LEN = 300;
const TARGET_GHOST_STRING_LEN = 220;

function encodeBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];

    const c0 = b0 >> 2;
    const c1 = ((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4);
    const c2 = b1 !== undefined ? ((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6) : -1;
    const c3 = b2 !== undefined ? b2 & 0x3f : -1;

    out += B64_ALPHABET[c0] ?? '';
    out += B64_ALPHABET[c1] ?? '';
    if (c2 >= 0) out += B64_ALPHABET[c2] ?? '';
    if (c3 >= 0) out += B64_ALPHABET[c3] ?? '';
  }
  return out;
}

function decodeBase64Url(str: string): Uint8Array | null {
  if (str.length === 0 || str.length > MAX_GHOST_STRING_LEN) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
  if (str.length % 4 === 1) return null;

  const lookup = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_ALPHABET.length; i++) {
    lookup[B64_ALPHABET.charCodeAt(i)] = i;
  }

  const out: number[] = [];
  for (let i = 0; i < str.length; i += 4) {
    const v0 = lookup[str.charCodeAt(i)] ?? -1;
    const v1 = lookup[str.charCodeAt(i + 1)] ?? -1;
    const v2 = i + 2 < str.length ? (lookup[str.charCodeAt(i + 2)] ?? -1) : -1;
    const v3 = i + 3 < str.length ? (lookup[str.charCodeAt(i + 3)] ?? -1) : -1;

    if (v0 < 0 || v1 < 0) return null;
    if (i + 2 < str.length && v2 < 0) return null;
    if (i + 3 < str.length && v3 < 0) return null;

    out.push((v0 << 2) | (v1 >> 4));
    if (v2 >= 0) {
      out.push(((v1 & 0x0f) << 4) | (v2 >> 2));
    }
    if (v3 >= 0) {
      out.push(((v2 & 0x03) << 6) | v3);
    }
  }

  return new Uint8Array(out);
}

/**
 * Ramer-Douglas-Peucker polyline simplification.
 */
export function simplifyRDP(points: readonly Vec2[], epsilon: number): Vec2[] {
  if (points.length <= 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [];

  let maxDist = 0;
  let index = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    if (!p) continue;
    const d = pointToSegment(p, first, last).distance;
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, index + 1), epsilon);
    const right = simplifyRDP(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [{ x: first.x, y: first.y }, { x: last.x, y: last.y }];
}

/**
 * Encodes a player path into a compact Base64URL string (< 220 chars) with quantized 0..255 coordinates.
 */
export function encodeGhostPath(points: readonly Vec2[]): string {
  if (points.length < 2) return '';

  let epsilon = 3.5;
  let simplified = simplifyRDP(points, epsilon);
  // Step up epsilon until encoded length fits inside TARGET_GHOST_STRING_LEN
  while (simplified.length > 82 && epsilon < 32) {
    epsilon += 2.5;
    simplified = simplifyRDP(points, epsilon);
  }
  if (simplified.length > 82) {
    // Subsample uniformly while keeping endpoints
    const step = (simplified.length - 1) / 80;
    const capped: Vec2[] = [];
    for (let i = 0; i <= 80; i++) {
      const pt = simplified[Math.min(simplified.length - 1, Math.round(i * step))];
      if (pt) capped.push(pt);
    }
    simplified = capped;
  }

  const w = BALANCE.playfield.logicalWidth;
  const h = BALANCE.playfield.logicalHeight;
  const bytes = new Uint8Array(simplified.length * 2);

  for (let i = 0; i < simplified.length; i++) {
    const pt = simplified[i];
    if (!pt) continue;
    const qx = Math.round((clamp(pt.x, 0, w) / w) * 255);
    const qy = Math.round((clamp(pt.y, 0, h) / h) * 255);
    bytes[i * 2] = qx;
    bytes[i * 2 + 1] = qy;
  }

  const encoded = encodeBase64Url(bytes);
  return encoded.length <= TARGET_GHOST_STRING_LEN ? encoded : encoded.slice(0, TARGET_GHOST_STRING_LEN);
}

/**
 * Strictly decodes a Base64URL ghost path, returning null on any invalid/malicious payload.
 */
export function decodeGhostPath(encoded: string): Vec2[] | null {
  const bytes = decodeBase64Url(encoded);
  if (!bytes || bytes.length < 4 || bytes.length % 2 !== 0) {
    return null;
  }

  const w = BALANCE.playfield.logicalWidth;
  const h = BALANCE.playfield.logicalHeight;
  const points: Vec2[] = [];

  for (let i = 0; i < bytes.length; i += 2) {
    const qx = bytes[i];
    const qy = bytes[i + 1];
    if (qx === undefined || qy === undefined) return null;
    points.push({
      x: Number(((qx / 255) * w).toFixed(2)),
      y: Number(((qy / 255) * h).toFixed(2)),
    });
  }

  return points.length >= 2 ? points : null;
}

export function buildChallengeQuery(params: {
  readonly mode: 'daily' | 'campaign';
  readonly date?: string;
  readonly room?: number;
  readonly ghostEncoded: string;
}): string {
  const parts: string[] = [`mode=${params.mode}`];
  if (params.mode === 'daily' && params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
    parts.push(`date=${params.date}`);
  }
  if (params.mode === 'campaign' && params.room !== undefined) {
    parts.push(`room=${Math.max(0, Math.min(84, Math.floor(params.room)))}`);
  }
  if (params.ghostEncoded.length > 0 && /^[A-Za-z0-9_-]+$/.test(params.ghostEncoded)) {
    parts.push(`ghost=${params.ghostEncoded}`);
  }
  return `?${parts.join('&')}`;
}

export function parseChallengeQuery(searchString: string): ChallengeParams | null {
  const clean = searchString.startsWith('?') ? searchString.slice(1) : searchString;
  if (clean.length === 0 || clean.length > 420) return null;

  const kv = new Map<string, string>();
  for (const pair of clean.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const key = pair.slice(0, eq);
    const val = pair.slice(eq + 1);
    kv.set(key, val);
  }

  const mode = kv.get('mode');
  const ghostRaw = kv.get('ghost');
  if ((mode !== 'daily' && mode !== 'campaign') || !ghostRaw) {
    return null;
  }

  const ghostPath = decodeGhostPath(ghostRaw);
  if (!ghostPath) return null;

  if (mode === 'daily') {
    const date = kv.get('date');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return null;
    }
    return { mode: 'daily', date, ghostPath };
  }

  const roomRaw = kv.get('room');
  const room = roomRaw !== undefined ? Number(roomRaw) : 0;
  if (!Number.isInteger(room) || room < 0 || room > 84) {
    return null;
  }
  return { mode: 'campaign', room, ghostPath };
}
