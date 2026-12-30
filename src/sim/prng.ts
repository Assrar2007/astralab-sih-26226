/**
 * Deterministic seeded pseudo-random generator (Mulberry32).
 * Enables repeatable demos and predictable unit tests.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic noise value in [-1, 1] for a given seed + tick + channel. */
export function sampleNoise(seed: number, tick: number, channel: number): number {
  const combined = (seed ^ Math.imul(tick + 1, 374761393) ^ Math.imul(channel + 7, 668265263)) >>> 0;
  return createSeededRng(combined)() * 2 - 1;
}

