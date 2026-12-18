import { describe, expect, it } from 'vitest';
import { fnv1a32, fnv1aHex, seedFromDateString } from '../../src/core/prng/hash';
import { createRng } from '../../src/core/prng/mulberry32';

describe('PRNG & Hashing Determinism', () => {
  it('computes deterministic FNV-1a 32-bit hashes and hex digests', () => {
    expect(fnv1a32('darkline')).toBe(fnv1a32('darkline'));
    expect(fnv1a32('darkline')).not.toBe(fnv1a32('DARKLINE'));
    expect(fnv1aHex('test')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('produces identical non-zero daily seeds for identical UTC date strings', () => {
    const s1 = seedFromDateString('2026-12-17');
    const s2 = seedFromDateString('2026-12-17');
    const s3 = seedFromDateString('2026-12-18');
    expect(s1).toBe(s2);
    expect(s1).not.toBe(0);
    expect(s1).not.toBe(s3);
  });

  it('generates identical Mulberry32 sequences for the same seed', () => {
    const a = createRng(123456);
    const b = createRng(123456);

    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());

    expect(seqA).toEqual(seqB);
    for (const val of seqA) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('respects nextInt and nextRange bounds and pick selection', () => {
    const rng = createRng(987654);
    for (let i = 0; i < 100; i++) {
      const n = rng.nextInt(3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
      expect(Number.isInteger(n)).toBe(true);

      const f = rng.nextRange(-5, 5);
      expect(f).toBeGreaterThanOrEqual(-5);
      expect(f).toBeLessThan(5);
    }

    const picked = rng.pick(['A', 'B', 'C'] as const);
    expect(['A', 'B', 'C']).toContain(picked);
    expect(() => rng.pick([])).toThrow();
  });
});
