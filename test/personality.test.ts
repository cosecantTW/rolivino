import { describe, expect, test } from 'bun:test';
import { applyPersonalityImpact, blendPersonality } from '../src/engine/personality';
import type { Universe } from '../src/types/universe';

const universe: Universe = {
  id: 'u',
  name: 'U',
  description: '',
  schema_version: 1,
  content_version: 1,
  turn: {
    unit_label: 'w',
    total_turns: 18,
    default_phase: { id: 'g', name: 'G' },
    phase_markers: [],
  },
  personality_dimensions: [],
  skill_types: [],
  reputation_circles: [],
  resource_types: [],
  constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
  pre_run_setup_steps: [],
  starting_location_id: 'x',
  descriptors: { skill: [], relationship: [], reputation: [] },
  themes: { default: { id: 'default', display_name: 'D', tokens: {} } },
};

describe('blendPersonality', () => {
  test('zero impact = no change', () => {
    expect(blendPersonality(50, 0, 0.7, 0.95)).toBe(50);
  });

  test('at v=0 alpha=1 (full impact lands)', () => {
    expect(blendPersonality(0, 5, 0.7, 0.95)).toBe(5);
    expect(blendPersonality(0, -5, 0.7, 0.95)).toBe(-5);
  });

  test('at extremes, push-along has high resistance', () => {
    // At v=95, alpha for along = 1 - 0.7 * 0.9025 ≈ 0.368
    // So +5 impact lands as ~1.84 -> v_new ≈ 96.84
    const r = blendPersonality(95, 5, 0.7, 0.95);
    expect(r).toBeCloseTo(96.84, 1);
    expect(r).toBeLessThan(100);
  });

  test('clamps to [-100, +100]', () => {
    expect(blendPersonality(99, 1000, 0.7, 0.95)).toBeLessThanOrEqual(100);
    expect(blendPersonality(-99, -1000, 0.7, 0.95)).toBeGreaterThanOrEqual(-100);
  });

  test('push-back (against) is harder than push-along', () => {
    const along = blendPersonality(80, 5, 0.7, 0.95) - 80;
    const against = 80 - blendPersonality(80, -5, 0.7, 0.95);
    expect(against).toBeLessThan(along);
  });

  test('extremity table — sample values', () => {
    // From content_authoring.md table: at v=50, push-along +5 -> 4.13 added, push-back -5 -> 3.81 removed
    const along = blendPersonality(50, 5, 0.7, 0.95) - 50;
    const against = 50 - blendPersonality(50, -5, 0.7, 0.95);
    expect(along).toBeCloseTo(4.13, 1);
    expect(against).toBeCloseTo(3.81, 1);
  });
});

describe('applyPersonalityImpact', () => {
  test('returns new vector, does not mutate input', () => {
    const v = { social: 30, ambition: 10 };
    const next = applyPersonalityImpact(v, 'social', 5, universe);
    expect(v.social).toBe(30); // input unchanged
    expect(next.social).toBeGreaterThan(30);
    expect(next.ambition).toBe(10);
  });

  test('uses 0 default for unknown axis', () => {
    const next = applyPersonalityImpact({}, 'novel_axis', 5, universe);
    expect(next.novel_axis).toBe(5);
  });
});
