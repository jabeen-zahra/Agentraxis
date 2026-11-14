/* ==========================================================================
   AGENTRAXIS CORE — Deterministic RNG
   --------------------------------------------------------------------------
   Every run is seeded. Same topology + same profile + same campaign + same
   seed ⇒ byte-identical frame sequence. That is the whole basis for the
   counterfactual feature: flip one control, replay the same seed, and every
   difference in the timeline is attributable to that control and nothing else.
   ========================================================================== */

export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Integer in [min, max]. */
  int(min: number, max: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  /** Uniformly pick one element. */
  pick<T>(items: readonly T[]): T;
  /** In-place-safe shuffled copy. */
  shuffle<T>(items: readonly T[]): T[];
  /** A fresh stream derived from this one, so adding a consumer cannot shift others. */
  fork(label: string): Rng;
  readonly seed: number;
}

/** xmur3 string hash — turns a seed string into a 32-bit state. */
export function hashSeed(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32 — small, fast, good enough for simulation, fully reproducible. */
export function createRng(seed: number | string, label = 'root'): Rng {
  const numericSeed = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  let state = (numericSeed ^ hashSeed(label)) >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const rng: Rng = {
    seed: numericSeed,
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
    shuffle: (items) => {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    fork: (childLabel) => createRng(numericSeed, `${label}/${childLabel}`),
  };

  return rng;
}

/** Latency sampled from a tool's declared range — keeps frame timing plausible. */
export function sampleLatency(rng: Rng, range: [number, number]): number {
  const [lo, hi] = range;
  // Mild right skew: real p99s are worse than the midpoint suggests.
  const u = rng.next();
  return Math.round(lo + (hi - lo) * Math.pow(u, 0.75));
}
