export interface SeededRng {
  next(): number;
  nextRange(min: number, max: number): number;
  nextInt(min: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  getState(): number;
}

/**
 * Deterministic Mulberry32 PRNG.
 */
export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function nextRange(min: number, max: number): number {
    return min + next() * (max - min);
  }

  function nextInt(min: number, maxInclusive: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(maxInclusive);
    return Math.floor(next() * (hi - lo + 1)) + lo;
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array.');
    }
    const index = Math.floor(next() * items.length);
    const item = items[index];
    if (item === undefined) {
      throw new Error('RNG pick index out of bounds.');
    }
    return item;
  }

  function getState(): number {
    return state >>> 0;
  }

  return {
    next,
    nextRange,
    nextInt,
    pick,
    getState,
  };
}
