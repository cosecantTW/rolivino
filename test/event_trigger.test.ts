import { describe, expect, test } from 'bun:test';
import type { ConditionContext } from '../src/engine/condition';
import { eligibleEvents } from '../src/engine/event_trigger';
import type { ContentLibrary } from '../src/types/content';
import type { Event } from '../src/types/event';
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

function makeEvent(over: Partial<Event> & { id: string }): Event {
  return {
    title: over.id,
    trigger: { type: 'and', conditions: [] },
    scenes: [],
    ...over,
  };
}

function makeContent(events: Event[]): ContentLibrary {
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
  for (const e of events) lib.events.set(e.id, e);
  return lib;
}

function ctx(state: RunState, progress: PlayerProgress, content: ContentLibrary): ConditionContext {
  return { state, progress, universe: makeUniverse(), content };
}

describe('eligibleEvents', () => {
  test('separates forced from natural', () => {
    const events = [
      makeEvent({ id: 'a', forced: true }),
      makeEvent({ id: 'b' }),
      makeEvent({ id: 'c', forced: true }),
    ];
    const c = ctx(makeState(), makeProgress(), makeContent(events));
    expect(eligibleEvents(c, { forcedOnly: true }).map((e) => e.id)).toEqual(['a', 'c']);
    expect(eligibleEvents(c, { forcedOnly: false }).map((e) => e.id)).toEqual(['b']);
  });

  test('sort by id ascending', () => {
    const events = [makeEvent({ id: 'z' }), makeEvent({ id: 'a' }), makeEvent({ id: 'm' })];
    const c = ctx(makeState(), makeProgress(), makeContent(events));
    expect(eligibleEvents(c, { forcedOnly: false }).map((e) => e.id)).toEqual(['a', 'm', 'z']);
  });

  test('once_per_run blocks re-fire', () => {
    const events = [makeEvent({ id: 'a', once_per_run: true })];
    const c = ctx(
      makeState({ event_occurrence_counts: { a: 1 } }),
      makeProgress(),
      makeContent(events),
    );
    expect(eligibleEvents(c, { forcedOnly: false })).toHaveLength(0);
  });

  test('max_occurrences_per_run blocks at threshold', () => {
    const events = [makeEvent({ id: 'a', max_occurrences_per_run: 3 })];
    const c2 = ctx(
      makeState({ event_occurrence_counts: { a: 2 } }),
      makeProgress(),
      makeContent(events),
    );
    expect(eligibleEvents(c2, { forcedOnly: false }).map((e) => e.id)).toEqual(['a']);
    const c3 = ctx(
      makeState({ event_occurrence_counts: { a: 3 } }),
      makeProgress(),
      makeContent(events),
    );
    expect(eligibleEvents(c3, { forcedOnly: false })).toHaveLength(0);
  });

  test('once_per_save blocks if seen ever', () => {
    const events = [makeEvent({ id: 'a', once_per_save: true })];
    const c1 = ctx(makeState(), makeProgress({ events_seen_ever: ['a'] }), makeContent(events));
    expect(eligibleEvents(c1, { forcedOnly: false })).toHaveLength(0);
    const c2 = ctx(makeState(), makeProgress(), makeContent(events));
    expect(eligibleEvents(c2, { forcedOnly: false })).toHaveLength(1);
  });

  test('trigger condition filtered out', () => {
    const events = [
      makeEvent({ id: 'a', trigger: { type: 'flag_set', flag: 'on' } }),
      makeEvent({ id: 'b' }),
    ];
    const c = ctx(makeState(), makeProgress(), makeContent(events));
    expect(eligibleEvents(c, { forcedOnly: false }).map((e) => e.id)).toEqual(['b']);

    const cWithFlag = ctx(makeState({ flags: { on: true } }), makeProgress(), makeContent(events));
    expect(eligibleEvents(cWithFlag, { forcedOnly: false }).map((e) => e.id)).toEqual(['a', 'b']);
  });
});
