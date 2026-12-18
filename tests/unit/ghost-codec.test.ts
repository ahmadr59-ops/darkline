import { describe, expect, it } from 'vitest';
import { ONBOARDING_LEVELS } from '../../src/config/onboarding.levels';
import {
  buildChallengeQuery,
  decodeGhostPath,
  encodeGhostPath,
  parseChallengeQuery,
  simplifyRDP,
} from '../../src/core/share/ghost-codec';
import { simulatePathExecution } from '../../src/core/simulation/path-runner';

describe('Ghost Codec & Challenge URL Security', () => {
  it('simplifies, encodes under 220 chars, and decodes accurately within <= 2px', () => {
    const densePath = Array.from({ length: 120 }, (_, i) => ({
      x: 200 + Math.sin((i / 119) * Math.PI) * 130,
      y: 600 - (i / 119) * 490,
    }));

    const simplified = simplifyRDP(densePath, 3);
    expect(simplified.length).toBeLessThan(densePath.length);

    const encoded = encodeGhostPath(densePath);
    expect(encoded.length).toBeGreaterThan(4);
    expect(encoded.length).toBeLessThanOrEqual(220);

    const decoded = decodeGhostPath(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.length).toBeGreaterThanOrEqual(2);
    expect(Math.abs((decoded?.[0]?.x ?? 0) - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs((decoded?.[0]?.y ?? 0) - 600)).toBeLessThanOrEqual(2);

    // Re-simulating decoded ghost path on Room 1 clears cleanly
    const room1 = ONBOARDING_LEVELS[0];
    if (room1 && decoded) {
      const sim = simulatePathExecution(room1, decoded, {
        fuseMultiplier: 1.5,
        usedPeek: false,
      });
      expect(sim.status).toBe('CLEARED');
    }
  });

  it('builds and parses daily & campaign challenge query strings safely', () => {
    const encoded = encodeGhostPath([
      { x: 200, y: 600 },
      { x: 320, y: 350 },
      { x: 200, y: 110 },
    ]);
    const q = buildChallengeQuery({
      mode: 'daily',
      date: '2026-12-17',
      ghostEncoded: encoded,
    });
    const parsed = parseChallengeQuery(q);
    expect(parsed).not.toBeNull();
    expect(parsed?.mode).toBe('daily');
    expect(parsed?.date).toBe('2026-12-17');
    expect(parsed?.ghostPath.length).toBe(3);
  });

  it('rejects XSS payloads, oversized strings, and invalid characters safely', () => {
    expect(decodeGhostPath('<script>alert(1)</script>')).toBeNull();
    expect(decodeGhostPath('A'.repeat(350))).toBeNull();
    expect(decodeGhostPath('!')).toBeNull();
    expect(parseChallengeQuery('?mode=daily&date=2026-12-17&ghost=<img src=x>')).toBeNull();
    expect(parseChallengeQuery('?mode=daily&date=invalid-date&ghost=AAAA')).toBeNull();
    expect(parseChallengeQuery('?mode=campaign&room=999&ghost=AAAA')).toBeNull();
  });
});
