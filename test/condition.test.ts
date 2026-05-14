import { describe, expect, test } from 'bun:test';
import { type ConditionContext, evaluateCondition } from '../src/engine/condition';
import type { Condition } from '../src/types/condition';
import type { ContentLibrary } from '../src/types/content';
import type { PlayerProgress } from '../src/types/progress';
import type { RunState } from '../src/types/runstate';
import type { Universe } from '../src/types/universe';

function makeRunState(overrides: Partial<RunState> = {}): RunState {
  return {
    universe_id: 'u',
    content_version: 1,
    content_snapshot_hash: 'hash',
    active_protagonist_id: 'p',
    current_turn: 1,
    current_location_id: 'lib',
    personality_vector: { social: 0, ambition: 0 },
    skills: { academic: 0 },
    relationships: {},
    reputations: {},
    resources: { time: 14, money: 0 },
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
    ...overrides,
  };
}

function makeProgress(overrides: Partial<PlayerProgress> = {}): PlayerProgress {
  return {
    unlocked_achievements: [],
    unlocked_item_library: [],
    unlocked_endings: [],
    events_seen_ever: [],
    tried_protagonist_ids: [],
    run_history: [],
    universe_completion: {},
    schema_version: 1,
    ...overrides,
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
      unit_label: 'week',
      total_turns: 18,
      default_phase: { id: 'general', name: 'General' },
      phase_markers: [
        { id: 'midterm', name: 'Midterm', from: 9, to: 9 },
        { id: 'finals', name: 'Finals', from: 18, to: 18 },
      ],
    },
    personality_dimensions: [],
    skill_types: [],
    reputation_circles: [],
    resource_types: [],
    constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
    pre_run_setup_steps: [],
    starting_location_id: 'lib',
    descriptors: { skill: [], relationship: [], reputation: [] },
    themes: { default: { id: 'default', display_name: 'D', tokens: {} } },
  };
}

function makeContent(): ContentLibrary {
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
  // biome-ignore lint/suspicious/noExplicitAny: test fixture
  lib.locations.set('lib', { id: 'lib', name: 'Library', tags: ['indoor', 'academic'] } as any);
  // biome-ignore lint/suspicious/noExplicitAny: test fixture
  lib.locations.set('field', { id: 'field', name: 'Field', tags: ['outdoor'] } as any);
  return lib;
}

function makeCtx(state: RunState, progress?: PlayerProgress): ConditionContext {
  return {
    state,
    progress: progress ?? makeProgress(),
    universe: makeUniverse(),
    content: makeContent(),
  };
}

describe('logical', () => {
  test('and: empty = true', () => {
    expect(evaluateCondition({ type: 'and', conditions: [] }, makeCtx(makeRunState()))).toBe(true);
  });

  test('or: empty = false', () => {
    expect(evaluateCondition({ type: 'or', conditions: [] }, makeCtx(makeRunState()))).toBe(false);
  });

  test('not inverts', () => {
    const c: Condition = { type: 'not', condition: { type: 'flag_set', flag: 'x' } };
    expect(evaluateCondition(c, makeCtx(makeRunState()))).toBe(true);
  });
});

describe('range conditions', () => {
  test('turn_in_range', () => {
    const s = makeRunState({ current_turn: 5 });
    expect(evaluateCondition({ type: 'turn_in_range', from: 1, to: 10 }, makeCtx(s))).toBe(true);
    expect(evaluateCondition({ type: 'turn_in_range', from: 6 }, makeCtx(s))).toBe(false);
    expect(evaluateCondition({ type: 'turn_in_range', to: 4 }, makeCtx(s))).toBe(false);
  });

  test('skill_in_range with default 0', () => {
    const s = makeRunState({ skills: { academic: 50 } });
    expect(
      evaluateCondition({ type: 'skill_in_range', skill_id: 'academic', min: 30 }, makeCtx(s)),
    ).toBe(true);
    expect(
      evaluateCondition({ type: 'skill_in_range', skill_id: 'unknown', min: 1 }, makeCtx(s)),
    ).toBe(false);
  });
});

describe('phase', () => {
  test('default phase when no marker', () => {
    const s = makeRunState({ current_turn: 5 });
    expect(evaluateCondition({ type: 'phase', phase_id: 'general' }, makeCtx(s))).toBe(true);
    expect(evaluateCondition({ type: 'phase', phase_id: 'midterm' }, makeCtx(s))).toBe(false);
  });

  test('marker phase when turn in range', () => {
    const s = makeRunState({ current_turn: 9 });
    expect(evaluateCondition({ type: 'phase', phase_id: 'midterm' }, makeCtx(s))).toBe(true);
  });
});

describe('location', () => {
  test('at_location', () => {
    const s = makeRunState({ current_location_id: 'lib' });
    expect(evaluateCondition({ type: 'at_location', location_id: 'lib' }, makeCtx(s))).toBe(true);
    expect(evaluateCondition({ type: 'at_location', location_id: 'field' }, makeCtx(s))).toBe(
      false,
    );
  });

  test('at_location_with_tag', () => {
    const s = makeRunState({ current_location_id: 'lib' });
    expect(evaluateCondition({ type: 'at_location_with_tag', tag: 'academic' }, makeCtx(s))).toBe(
      true,
    );
    expect(evaluateCondition({ type: 'at_location_with_tag', tag: 'outdoor' }, makeCtx(s))).toBe(
      false,
    );
  });
});

describe('action / companion', () => {
  test('last_action_was', () => {
    const s = makeRunState({
      action_log: [
        { turn: 1, location_id: 'lib', action_id: 'self_study' },
        { turn: 1, location_id: 'lib', action_id: 'rest' },
      ],
    });
    expect(evaluateCondition({ type: 'last_action_was', action_id: 'rest' }, makeCtx(s))).toBe(
      true,
    );
    expect(
      evaluateCondition({ type: 'last_action_was', action_id: 'self_study' }, makeCtx(s)),
    ).toBe(false);
  });

  test('last_companion_was', () => {
    const s = makeRunState({
      action_log: [
        {
          turn: 1,
          location_id: 'lib',
          action_id: 'study_with_someone',
          companion_character_ids: ['chen', 'yu'],
        },
      ],
    });
    expect(
      evaluateCondition({ type: 'last_companion_was', character_id: 'chen' }, makeCtx(s)),
    ).toBe(true);
    expect(evaluateCondition({ type: 'last_companion_was', character_id: 'lin' }, makeCtx(s))).toBe(
      false,
    );
  });
});

describe('flags / events / achievements', () => {
  test('flag_set / flag_not_set', () => {
    const s = makeRunState({ flags: { x: true } });
    expect(evaluateCondition({ type: 'flag_set', flag: 'x' }, makeCtx(s))).toBe(true);
    expect(evaluateCondition({ type: 'flag_set', flag: 'y' }, makeCtx(s))).toBe(false);
    expect(evaluateCondition({ type: 'flag_not_set', flag: 'y' }, makeCtx(s))).toBe(true);
  });

  test('event_seen_this_run', () => {
    const s = makeRunState({ event_occurrence_counts: { ev_a: 1 } });
    expect(evaluateCondition({ type: 'event_seen_this_run', event_id: 'ev_a' }, makeCtx(s))).toBe(
      true,
    );
    expect(evaluateCondition({ type: 'event_seen_this_run', event_id: 'ev_b' }, makeCtx(s))).toBe(
      false,
    );
  });

  test('event_seen_ever', () => {
    const p = makeProgress({ events_seen_ever: ['ev_x'] });
    expect(
      evaluateCondition({ type: 'event_seen_ever', event_id: 'ev_x' }, makeCtx(makeRunState(), p)),
    ).toBe(true);
  });

  test('achievement_unlocked', () => {
    const p = makeProgress({ unlocked_achievements: ['ach_first'] });
    expect(
      evaluateCondition(
        { type: 'achievement_unlocked', achievement_id: 'ach_first' },
        makeCtx(makeRunState(), p),
      ),
    ).toBe(true);
  });

  test('runs_completed_in_range', () => {
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    const p = makeProgress({ run_history: [{}, {}, {}] as any });
    expect(
      evaluateCondition({ type: 'runs_completed_in_range', min: 3 }, makeCtx(makeRunState(), p)),
    ).toBe(true);
    expect(
      evaluateCondition({ type: 'runs_completed_in_range', min: 4 }, makeCtx(makeRunState(), p)),
    ).toBe(false);
  });
});

describe('items', () => {
  test('item_in_loadout', () => {
    const s = makeRunState({ loadout_item_ids: ['item_a'] });
    expect(evaluateCondition({ type: 'item_in_loadout', item_id: 'item_a' }, makeCtx(s))).toBe(
      true,
    );
    expect(evaluateCondition({ type: 'item_in_loadout', item_id: 'item_b' }, makeCtx(s))).toBe(
      false,
    );
  });

  test('item_in_inventory', () => {
    const s = makeRunState({ in_run_inventory: [{ item_id: 'energy_drink', quantity: 2 }] });
    expect(
      evaluateCondition({ type: 'item_in_inventory', item_id: 'energy_drink' }, makeCtx(s)),
    ).toBe(true);
    expect(evaluateCondition({ type: 'item_in_inventory', item_id: 'textbook' }, makeCtx(s))).toBe(
      false,
    );
  });
});

describe('protagonist demographics', () => {
  function ctxWithProtagonist(opts: { gender?: string; age?: number }): ConditionContext {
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
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib.characters.set('p', {
      id: 'p',
      display_name: 'Player',
      short_description: '',
      is_protagonist: true,
      gender: opts.gender,
      age: opts.age,
      portraits: { neutral: 'p.png' },
      // biome-ignore lint/suspicious/noExplicitAny: test fixture
    } as any);
    return {
      state: makeRunState({ active_protagonist_id: 'p' }),
      progress: makeProgress(),
      universe: makeUniverse(),
      content: lib,
    };
  }

  test('protagonist_gender_is matches when gender set', () => {
    expect(
      evaluateCondition(
        { type: 'protagonist_gender_is', gender: 'female' },
        ctxWithProtagonist({ gender: 'female' }),
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        { type: 'protagonist_gender_is', gender: 'female' },
        ctxWithProtagonist({ gender: 'male' }),
      ),
    ).toBe(false);
  });

  test('protagonist_gender_is fails when protagonist has no gender', () => {
    expect(
      evaluateCondition(
        { type: 'protagonist_gender_is', gender: 'female' },
        ctxWithProtagonist({}),
      ),
    ).toBe(false);
  });

  test('protagonist_age_in_range matches inclusive bounds', () => {
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', min: 18, max: 25 },
        ctxWithProtagonist({ age: 19 }),
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', min: 18, max: 25 },
        ctxWithProtagonist({ age: 18 }),
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', min: 18, max: 25 },
        ctxWithProtagonist({ age: 25 }),
      ),
    ).toBe(true);
  });

  test('protagonist_age_in_range fails outside bounds or when age missing', () => {
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', min: 18, max: 25 },
        ctxWithProtagonist({ age: 28 }),
      ),
    ).toBe(false);
    expect(
      evaluateCondition({ type: 'protagonist_age_in_range', min: 18 }, ctxWithProtagonist({})),
    ).toBe(false);
  });

  test('open-ended min or max', () => {
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', max: 21 },
        ctxWithProtagonist({ age: 19 }),
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        { type: 'protagonist_age_in_range', min: 30 },
        ctxWithProtagonist({ age: 32 }),
      ),
    ).toBe(true);
  });
});

describe('custom', () => {
  test('registered handler runs', () => {
    const ctx = makeCtx(makeRunState());
    ctx.customPredicates = {
      always_true: () => true,
      always_false: () => false,
    };
    expect(evaluateCondition({ type: 'custom', predicate_id: 'always_true' }, ctx)).toBe(true);
    expect(evaluateCondition({ type: 'custom', predicate_id: 'always_false' }, ctx)).toBe(false);
  });

  test('unregistered handler throws', () => {
    expect(() =>
      evaluateCondition({ type: 'custom', predicate_id: 'missing' }, makeCtx(makeRunState())),
    ).toThrow(/missing/);
  });
});
