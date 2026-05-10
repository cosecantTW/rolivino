import { describe, expect, test } from 'bun:test';
import type { ConditionContext } from '../src/engine/condition';
import { type EndingContext, resolveEnding, scoreEnding } from '../src/engine/ending';
import type { ContentLibrary } from '../src/types/content';
import type { Ending, ScoreFormula } from '../src/types/ending';
import type { PlayerProgress } from '../src/types/progress';
import type { RunState } from '../src/types/runstate';
import type { Universe } from '../src/types/universe';

function makeState(over: Partial<RunState> = {}): RunState {
  return {
    universe_id: 'u',
    content_version: 1,
    content_snapshot_hash: 'h',
    active_protagonist_id: 'p',
    current_turn: 18,
    current_location_id: 'x',
    personality_vector: { social: 0 },
    skills: {},
    relationships: {},
    reputations: {},
    resources: {},
    resource_modifiers: [],
    flags: {},
    loadout_item_ids: [],
    in_run_inventory: [],
    event_log: [],
    event_occurrence_counts: {},
    pending_event_queue: [],
    achieved_in_run: [],
    deferred_notifications: [],
    action_log: [],
    initial_rng_seed: 0,
    rng_state: 0,
    ...over,
  };
}

function makeProgress(over: Partial<PlayerProgress> = {}): PlayerProgress {
  return {
    unlocked_achievements: [],
    unlocked_item_library: [],
    unlocked_endings: [],
    events_seen_ever: [],
    tried_protagonist_ids: [],
    run_history: [],
    universe_completion: {},
    schema_version: 1,
    ...over,
  };
}

function makeUniverse(): Universe {
  return {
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
}

function makeEnding(over: Partial<Ending> & { id: string; priority: number }): Ending {
  return {
    name: over.id,
    description: '',
    trigger: { type: 'and', conditions: [] },
    ...over,
  };
}

function makeContent(endings: Ending[]): ContentLibrary {
  const lib: ContentLibrary = {
    events: new Map(),
    characters: new Map(),
    locations: new Map(),
    actions: new Map(),
    items: new Map(),
    achievements: new Map(),
    endings: new Map(),
    shops: new Map(),
  };
  for (const e of endings) lib.endings.set(e.id, e);
  return lib;
}

function ctx(state: RunState, progress: PlayerProgress, content: ContentLibrary): EndingContext {
  return { state, progress, universe: makeUniverse(), content };
}

describe('scoreEnding', () => {
  test('no formula = 0', () => {
    expect(scoreEnding(undefined, ctx(makeState(), makeProgress(), makeContent([])))).toBe(0);
  });

  test('base + sum of weights', () => {
    const formula: ScoreFormula = {
      base: 10,
      personality: { social: 1 },
      skills: { academic: 0.5 },
    };
    const c = ctx(
      makeState({ personality_vector: { social: 50 }, skills: { academic: 80 } }),
      makeProgress(),
      makeContent([]),
    );
    expect(scoreEnding(formula, c)).toBe(10 + 50 + 40);
  });

  test('flag bonuses', () => {
    const formula: ScoreFormula = {
      flag_bonuses: { has_charm: 25, completed_quest: -10 },
    };
    const c = ctx(makeState({ flags: { has_charm: true } }), makeProgress(), makeContent([]));
    expect(scoreEnding(formula, c)).toBe(25);
  });

  test('custom score handler', () => {
    const formula: ScoreFormula = { custom: { formula_id: 'extreme', args: {} } };
    const c: EndingContext = {
      ...ctx(makeState(), makeProgress(), makeContent([])),
      customScoreHandlers: { extreme: () => 99 },
    };
    expect(scoreEnding(formula, c)).toBe(99);
  });

  test('throws on unregistered custom', () => {
    const formula: ScoreFormula = { custom: { formula_id: 'missing' } };
    expect(() => scoreEnding(formula, ctx(makeState(), makeProgress(), makeContent([])))).toThrow();
  });
});

describe('resolveEnding', () => {
  test('null when no ending matches', () => {
    expect(resolveEnding(ctx(makeState(), makeProgress(), makeContent([])))).toBeNull();
  });

  test('higher priority wins', () => {
    const endings = [
      makeEnding({ id: 'fallback', priority: 0 }),
      makeEnding({ id: 'specific', priority: 100 }),
    ];
    const r = resolveEnding(ctx(makeState(), makeProgress(), makeContent(endings)));
    expect(r?.id).toBe('specific');
  });

  test('only eligible (trigger passes)', () => {
    const endings = [
      makeEnding({
        id: 'fallback',
        priority: -1000,
      }),
      makeEnding({
        id: 'gated',
        priority: 100,
        trigger: { type: 'flag_set', flag: 'won' },
      }),
    ];
    const r = resolveEnding(ctx(makeState(), makeProgress(), makeContent(endings)));
    expect(r?.id).toBe('fallback');
  });

  test('within tier, score breaks tie', () => {
    const endings = [
      makeEnding({
        id: 'introvert',
        priority: 100,
        score_formula: { personality: { social: -1 } },
      }),
      makeEnding({
        id: 'extrovert',
        priority: 100,
        score_formula: { personality: { social: 1 } },
      }),
    ];
    const introvertSide = resolveEnding(
      ctx(makeState({ personality_vector: { social: -50 } }), makeProgress(), makeContent(endings)),
    );
    expect(introvertSide?.id).toBe('introvert');

    const extrovertSide = resolveEnding(
      ctx(makeState({ personality_vector: { social: 60 } }), makeProgress(), makeContent(endings)),
    );
    expect(extrovertSide?.id).toBe('extrovert');
  });

  test('alphabetical id tie-break when scores equal', () => {
    const endings = [
      makeEnding({ id: 'b', priority: 100, score_formula: { base: 10 } }),
      makeEnding({ id: 'a', priority: 100, score_formula: { base: 10 } }),
    ];
    expect(resolveEnding(ctx(makeState(), makeProgress(), makeContent(endings)))?.id).toBe('a');
  });
});
