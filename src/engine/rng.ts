/**
 * Mulberry32 — pure 32-bit PRNG.
 * Same input state always produces same output value + next state.
 * Used by the engine for deterministic random rolls (event probability, etc.).
 */

/** Advance the RNG state once and return the value in [0, 1). */
export function nextRng(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (state + 0x6d2b79f5) | 0 };
}

/** Roll once: returns true if value < probability. Useful for natural event probability gates. */
export function rollProbability(
  state: number,
  probability: number,
): { hit: boolean; nextState: number } {
  if (probability <= 0) return { hit: false, nextState: state };
  if (probability >= 1) return { hit: true, nextState: state };
  const { value, nextState } = nextRng(state);
  return { hit: value < probability, nextState };
}

/** Generate an initial seed from system entropy. NOT pure; only used at run start. */
export function generateInitialSeed(): number {
  return (Math.random() * 0x100000000) | 0;
}
