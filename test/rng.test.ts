import { describe, expect, test } from 'bun:test';
import { generateInitialSeed, nextRng, rollProbability } from '../src/engine/rng';

describe('Mulberry32 RNG', () => {
  test('same seed produces same value', () => {
    const a = nextRng(12345);
    const b = nextRng(12345);
    expect(a.value).toBe(b.value);
    expect(a.nextState).toBe(b.nextState);
  });

  test('value in [0, 1)', () => {
    for (let s = 0; s < 100; s++) {
      const { value } = nextRng(s * 7919);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  test('different seeds produce different values', () => {
    const a = nextRng(1);
    const b = nextRng(2);
    expect(a.value).not.toBe(b.value);
  });

  test('sequence is deterministic across many steps', () => {
    let s1 = 42;
    let s2 = 42;
    const seq1: number[] = [];
    const seq2: number[] = [];
    for (let i = 0; i < 100; i++) {
      const r1 = nextRng(s1);
      const r2 = nextRng(s2);
      seq1.push(r1.value);
      seq2.push(r2.value);
      s1 = r1.nextState;
      s2 = r2.nextState;
    }
    expect(seq1).toEqual(seq2);
  });
});

describe('rollProbability', () => {
  test('probability 0 always returns false; state unchanged', () => {
    const r = rollProbability(99, 0);
    expect(r.hit).toBe(false);
    expect(r.nextState).toBe(99);
  });

  test('probability 1 always returns true; state unchanged', () => {
    const r = rollProbability(99, 1);
    expect(r.hit).toBe(true);
    expect(r.nextState).toBe(99);
  });

  test('probability negative clamps to 0', () => {
    expect(rollProbability(0, -0.5).hit).toBe(false);
  });

  test('probability > 1 clamps to 1', () => {
    expect(rollProbability(0, 1.5).hit).toBe(true);
  });

  test('repeated rolls with same seed produce same result', () => {
    const a = rollProbability(7777, 0.3);
    const b = rollProbability(7777, 0.3);
    expect(a.hit).toBe(b.hit);
    expect(a.nextState).toBe(b.nextState);
  });

  test('roll distribution roughly matches probability over many trials', () => {
    let state = 1234;
    let hits = 0;
    const trials = 10000;
    for (let i = 0; i < trials; i++) {
      const r = rollProbability(state, 0.3);
      if (r.hit) hits++;
      state = r.nextState;
    }
    const ratio = hits / trials;
    expect(ratio).toBeGreaterThan(0.27);
    expect(ratio).toBeLessThan(0.33);
  });
});

describe('generateInitialSeed', () => {
  test('returns a 32-bit integer', () => {
    const s = generateInitialSeed();
    expect(Number.isInteger(s)).toBe(true);
  });
});
