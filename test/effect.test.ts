import { describe, expect, test } from 'bun:test';
import { applyEffect, applyEffects, type EffectContext } from '../src/engine/effect';
import type { ContentLibrary } from '../src/types/content';
import type { Effect } from '../src/types/effect';
import type { PlayerProgress } from '../src/types/progress';
import type { RunState } from '../src/types/runstate';
import type { Universe } from '../src/types/universe';

function makeState(over: Partial<RunState> = {}): RunState {
  return {
    universe_id: 'u',
    content_version: 1,
    content_snapshot_hash: 'h',
    active_protagonist_id: 'p',
    current_turn: 1,
    current_location_id: 'x',
    personality_vector: {},
    skills: {},
    relationships: {},
    reputations: {},
    resources: { time: 14, money: 100 },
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

function makeUniverse(over: Partial<Universe> = {}): Universe {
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
    skill_types: [{ id: 'academic', label: 'A', initial_value: 0, max: 100 }],
    reputation_circles: [],
    resource_types: [
      { id: 'time', label: 'T', per_turn_amount: 14, max: 14 },
      { id: 'money', label: 'M', per_turn_amount: 0, max: 1000 },
    ],
    constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
    pre_run_setup_steps: [],
    starting_location_id: 'x',
    descriptors: { skill: [], relationship: [], reputation: [] },
    themes: { default: { id: 'default', display_name: 'D', tokens: {} } },
    ...over,
  };
}

function makeContent(): ContentLibrary {
  return {
    events: new Map(),
    characters: new Map(),
    locations: new Map(),
    actions: new Map(),
    items: new Map(),
    achievements: new Map(),
    endings: new Map(),
    shops: new Map(),
  };
}

function ctx(): EffectContext {
  return { universe: makeUniverse(), content: makeContent() };
}

function apply(effect: Effect, state: RunState = makeState(), progress = makeProgress()) {
  return applyEffect(state, progress, effect, ctx());
}

describe('purity', () => {
  test('does not mutate input state', () => {
    const s = makeState({ resources: { time: 5 } });
    const before = JSON.stringify(s);
    apply({ kind: 'resource_add', resource_id: 'time', amount: 3 }, s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('resource effects', () => {
  test('resource_add clamps at effective max', () => {
    const r = apply({ kind: 'resource_add', resource_id: 'time', amount: 100 });
    expect(r.state.resources.time).toBe(14);
  });
  test('resource_add clamps at 0', () => {
    const r = apply({ kind: 'resource_add', resource_id: 'time', amount: -100 });
    expect(r.state.resources.time).toBe(0);
  });
  test('resource_set clamps', () => {
    const r = apply({ kind: 'resource_set', resource_id: 'time', value: 999 });
    expect(r.state.resources.time).toBe(14);
  });
  test('resource_max_modifier this_turn sets expiry', () => {
    const s = makeState({ current_turn: 5 });
    const r = apply(
      {
        kind: 'resource_max_modifier',
        resource_id: 'time',
        delta: 3,
        duration: 'this_turn',
      },
      s,
    );
    expect(r.state.resource_modifiers).toHaveLength(1);
    expect(r.state.resource_modifiers[0]?.expires_at_turn_end).toBe(5);
  });
  test('resource_per_turn_modifier this_run no expiry', () => {
    const r = apply({
      kind: 'resource_per_turn_modifier',
      resource_id: 'time',
      delta: -7,
      duration: 'this_run',
    });
    expect(r.state.resource_modifiers[0]?.expires_at_turn_end).toBeUndefined();
  });
});

describe('personality effect', () => {
  test('personality_impact applies blend', () => {
    const s = makeState({ personality_vector: { social: 0 } });
    const r = apply({ kind: 'personality_impact', axis_id: 'social', amount: 10 }, s);
    expect(r.state.personality_vector.social).toBe(10);
  });
});

describe('skill effects', () => {
  test('skill_add clamps at universe max', () => {
    const r = apply({ kind: 'skill_add', skill_id: 'academic', amount: 200 });
    expect(r.state.skills.academic).toBe(100);
  });
  test('skill_set clamps', () => {
    const r = apply({ kind: 'skill_set', skill_id: 'academic', value: -50 });
    expect(r.state.skills.academic).toBe(0);
  });
});

describe('relationship / reputation', () => {
  test('relationship_add clamps to ±100', () => {
    const r = apply({ kind: 'relationship_add', character_id: 'a', amount: 200 });
    expect(r.state.relationships.a).toBe(100);
    const r2 = apply({ kind: 'relationship_add', character_id: 'a', amount: -200 });
    expect(r2.state.relationships.a).toBe(-100);
  });
  test('reputation_set clamps', () => {
    const r = apply({ kind: 'reputation_set', circle_id: 'dorm', value: 200 });
    expect(r.state.reputations.dorm).toBe(100);
  });
});

describe('companion-targeted effects', () => {
  test('relationship_add_companions applies to current_action_companion_ids', () => {
    const s = makeState({
      current_action_companion_ids: ['a', 'b'],
      relationships: { a: 0, b: 0 },
    });
    const r = apply({ kind: 'relationship_add_companions', amount: 5 }, s);
    expect(r.state.relationships.a).toBe(5);
    expect(r.state.relationships.b).toBe(5);
  });
  test('no-op when no companions', () => {
    const s = makeState();
    const r = apply({ kind: 'relationship_add_companions', amount: 5 }, s);
    expect(r.state.relationships).toEqual({});
  });
});

describe('flags', () => {
  test('flag_set then flag_clear', () => {
    let r = apply({ kind: 'flag_set', flag: 'x' });
    expect(r.state.flags.x).toBe(true);
    r = apply({ kind: 'flag_clear', flag: 'x' }, r.state);
    expect(r.state.flags.x).toBeUndefined();
  });
});

describe('items', () => {
  test('item_grant non-unique stacks quantity', () => {
    const c: EffectContext = {
      universe: makeUniverse(),
      content: makeContent(),
    };
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    c.content.items.set('drink', {
      id: 'drink',
      activation: { kind: 'consumable', effects: [] },
    } as any);
    let s = makeState();
    let r = applyEffect(s, makeProgress(), { kind: 'item_grant', item_id: 'drink' }, c);
    s = r.state;
    r = applyEffect(s, makeProgress(), { kind: 'item_grant', item_id: 'drink' }, c);
    expect(r.state.in_run_inventory[0]).toEqual({ item_id: 'drink', quantity: 2 });
  });

  test('item_grant unique rejects duplicate', () => {
    const c: EffectContext = { universe: makeUniverse(), content: makeContent() };
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    c.content.items.set('charm', {
      id: 'charm',
      unique: true,
      activation: { kind: 'passive', effects: [] },
    } as any);
    let s = makeState();
    let r = applyEffect(s, makeProgress(), { kind: 'item_grant', item_id: 'charm' }, c);
    s = r.state;
    r = applyEffect(s, makeProgress(), { kind: 'item_grant', item_id: 'charm' }, c);
    expect(r.state.in_run_inventory).toEqual([{ item_id: 'charm', quantity: 1 }]);
  });

  test('item_consume decrements then removes', () => {
    const s = makeState({ in_run_inventory: [{ item_id: 'drink', quantity: 2 }] });
    let r = apply({ kind: 'item_consume', item_id: 'drink' }, s);
    expect(r.state.in_run_inventory[0]?.quantity).toBe(1);
    r = apply({ kind: 'item_consume', item_id: 'drink' }, r.state);
    expect(r.state.in_run_inventory).toHaveLength(0);
  });
});

describe('queue_event', () => {
  test('appends event_id', () => {
    let r = apply({ kind: 'queue_event', event_id: 'ev_x' });
    expect(r.state.pending_event_queue).toEqual(['ev_x']);
    r = apply({ kind: 'queue_event', event_id: 'ev_y' }, r.state);
    expect(r.state.pending_event_queue).toEqual(['ev_x', 'ev_y']);
  });
});

describe('unlock_item', () => {
  test('adds to library if not present', () => {
    const r = apply({ kind: 'unlock_item', item_id: 'item_a' });
    expect(r.progress.unlocked_item_library).toEqual(['item_a']);
  });
  test('idempotent', () => {
    let r = apply({ kind: 'unlock_item', item_id: 'item_a' });
    r = apply({ kind: 'unlock_item', item_id: 'item_a' }, r.state, r.progress);
    expect(r.progress.unlocked_item_library).toEqual(['item_a']);
  });
});

describe('custom', () => {
  test('registered handler runs', () => {
    const c: EffectContext = {
      universe: makeUniverse(),
      content: makeContent(),
      customEffects: {
        bump_score: (state, progress) => ({
          state: { ...state, flags: { ...state.flags, custom_ran: true } },
          progress,
        }),
      },
    };
    const r = applyEffect(
      makeState(),
      makeProgress(),
      { kind: 'custom', effect_id: 'bump_score' },
      c,
    );
    expect(r.state.flags.custom_ran).toBe(true);
  });

  test('unregistered throws', () => {
    expect(() => apply({ kind: 'custom', effect_id: 'missing' })).toThrow(/missing/);
  });
});

describe('applyEffects fold', () => {
  test('order matters; later effects see post-mutation state', () => {
    const r = applyEffects(
      makeState(),
      makeProgress(),
      [
        { kind: 'flag_set', flag: 'a' },
        { kind: 'skill_add', skill_id: 'academic', amount: 10 },
        { kind: 'flag_set', flag: 'b' },
      ],
      ctx(),
    );
    expect(r.state.flags).toEqual({ a: true, b: true });
    expect(r.state.skills.academic).toBe(10);
  });
});
