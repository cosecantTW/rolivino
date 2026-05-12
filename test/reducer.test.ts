import { describe, expect, test } from 'bun:test';
import { makeFreshProgress, reduce, startNewRun } from '../src/engine/reducer';
import type { Action } from '../src/types/action';
import type { Character } from '../src/types/character';
import type { ContentLibrary } from '../src/types/content';
import type { Ending } from '../src/types/ending';
import type { Event } from '../src/types/event';
import type { ReducerContext, SessionState } from '../src/types/intent';
import type { Item } from '../src/types/item';
import type { Location } from '../src/types/location';
import type { Universe } from '../src/types/universe';

function makeUniverse(over: Partial<Universe> = {}): Universe {
  return {
    id: 'u',
    name: 'U',
    description: '',
    schema_version: 1,
    content_version: 1,
    turn: {
      unit_label: 'w',
      total_turns: 3,
      default_phase: { id: 'general', name: 'General' },
      phase_markers: [],
    },
    personality_dimensions: [
      { axis_id: 'social', pole_negative_label: 'I', pole_positive_label: 'E', initial_value: 0 },
    ],
    skill_types: [{ id: 'academic', label: 'A', initial_value: 0, max: 100 }],
    reputation_circles: [],
    resource_types: [
      { id: 'time', label: 'T', per_turn_amount: 4, max: 4 },
      { id: 'money', label: 'M', per_turn_amount: 0, max: 1000 },
    ],
    constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
    pre_run_setup_steps: [{ kind: 'select_protagonist' }, { kind: 'departure_confirmation' }],
    starting_location_id: 'lib',
    descriptors: { skill: [], relationship: [], reputation: [] },
    themes: { default: { id: 'default', display_name: 'D', tokens: {} } },
    ...over,
  };
}

function makeProtagonist(): Character {
  return {
    id: 'hero',
    display_name: 'Hero',
    short_description: '',
    is_protagonist: true,
    portraits: { neutral: 'hero/neutral.png' },
  };
}

function makeNpc(id: string): Character {
  return {
    id,
    display_name: id,
    short_description: '',
    portraits: { neutral: `${id}/neutral.png` },
  };
}

function makeLocation(id: string, action_ids: string[]): Location {
  return {
    id,
    name: id,
    position: { x: 0, y: 0 },
    background_image: `${id}.png`,
    available_action_ids: action_ids,
  };
}

function makeAction(id: string, over: Partial<Action> = {}): Action {
  return { id, label: id, ...over };
}

function makeEvent(over: Partial<Event> & { id: string }): Event {
  return {
    title: over.id,
    trigger: { type: 'and', conditions: [] },
    scenes: [],
    ...over,
  };
}

function makeContent(over: Partial<ContentLibrary> = {}): ContentLibrary {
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
  if (over.events) lib.events = over.events;
  if (over.characters) lib.characters = over.characters;
  if (over.locations) lib.locations = over.locations;
  if (over.actions) lib.actions = over.actions;
  if (over.items) lib.items = over.items;
  if (over.achievements) lib.achievements = over.achievements;
  if (over.endings) lib.endings = over.endings;
  if (over.shops) lib.shops = over.shops;
  return lib;
}

function ctxFor(content: ContentLibrary, universe = makeUniverse()): ReducerContext {
  return {
    universe,
    content,
    progress: makeFreshProgress(universe.id),
    content_snapshot_hash: 'test_hash',
  };
}

describe('main_menu', () => {
  test('any intent fails with invalid_state_transition', () => {
    const r = reduce(
      { kind: 'main_menu' },
      { kind: 'select_protagonist', protagonist_id: 'x' },
      ctxFor(makeContent()),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_state_transition');
  });
});

describe('pre-run flow', () => {
  test('select_protagonist + select_items + confirm_departure builds RunState', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', []));
    const ctx = ctxFor(makeContent({ characters, locations }));

    let session: SessionState = startNewRun();
    let progress = ctx.progress;

    const r1 = reduce(
      session,
      { kind: 'select_protagonist', protagonist_id: 'hero' },
      { ...ctx, progress },
    );
    expect(r1.ok).toBe(true);
    session = r1.session;
    progress = r1.progress;

    const r2 = reduce(session, { kind: 'select_items', item_ids: [] }, { ...ctx, progress });
    expect(r2.ok).toBe(true);
    session = r2.session;
    progress = r2.progress;

    const r3 = reduce(
      session,
      { kind: 'confirm_departure', initial_rng_seed: 12345 },
      { ...ctx, progress },
    );
    expect(r3.ok).toBe(true);
    expect(r3.session.kind).toBe('in_run');
    if (r3.session.kind === 'in_run') {
      expect(r3.session.run.active_protagonist_id).toBe('hero');
      expect(r3.session.run.current_turn).toBe(1);
      expect(r3.session.run.current_location_id).toBe('lib');
      expect(r3.session.run.initial_rng_seed).toBe(12345);
      expect(r3.session.run.rng_state).toBe(12345);
      expect(r3.session.run.resources.time).toBe(4);
    }
  });

  test('confirm_departure without protagonist fails', () => {
    const ctx = ctxFor(makeContent());
    const session: SessionState = startNewRun();
    const r = reduce(session, { kind: 'confirm_departure', initial_rng_seed: 0 }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_state_transition');
  });

  test('abandon during pre_run returns to main_menu', () => {
    const ctx = ctxFor(makeContent());
    const session: SessionState = startNewRun();
    const r = reduce(session, { kind: 'abandon_run' }, ctx);
    expect(r.ok).toBe(true);
    expect(r.session.kind).toBe('main_menu');
  });
});

// Helpers for in-run tests
function startedRun(over: Partial<{ universe: Universe; content: ContentLibrary }> = {}) {
  const characters = new Map<string, Character>();
  characters.set('hero', makeProtagonist());
  characters.set('chen', makeNpc('chen'));
  const locations = new Map<string, Location>();
  locations.set('lib', makeLocation('lib', ['self_study', 'rest']));
  locations.set('shop', makeLocation('shop', []));
  const actions = new Map<string, Action>();
  actions.set(
    'self_study',
    makeAction('self_study', {
      resource_costs: { time: 1 },
      effects: [
        { kind: 'skill_add', skill_id: 'academic', amount: 5 },
        { kind: 'personality_impact', axis_id: 'social', amount: -3 },
      ],
    }),
  );
  actions.set('rest', makeAction('rest', { resource_costs: { time: 1 } }));

  const content = makeContent({
    characters,
    locations,
    actions,
    ...(over.content
      ? {
          events: over.content.events,
          items: over.content.items,
          shops: over.content.shops,
          endings: over.content.endings,
        }
      : {}),
  });
  // merge over.content into the constructed library
  if (over.content) {
    for (const [k, v] of over.content.events) content.events.set(k, v);
    for (const [k, v] of over.content.items) content.items.set(k, v);
    for (const [k, v] of over.content.shops) content.shops.set(k, v);
    for (const [k, v] of over.content.endings) content.endings.set(k, v);
  }

  const universe = over.universe ?? makeUniverse();
  const ctx: ReducerContext = {
    universe,
    content,
    progress: makeFreshProgress(universe.id),
    content_snapshot_hash: 'test_hash',
  };
  let session: SessionState = startNewRun();
  let progress = ctx.progress;
  for (const intent of [
    { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
    { kind: 'select_items' as const, item_ids: [] },
    { kind: 'confirm_departure' as const, initial_rng_seed: 42 },
  ]) {
    const r = reduce(session, intent, { ...ctx, progress });
    if (!r.ok) throw new Error(`startedRun setup failed: ${JSON.stringify(r.error)}`);
    session = r.session;
    progress = r.progress;
  }
  return { session, progress, ctx };
}

describe('execute_action', () => {
  test('applies effects + costs + log entry', () => {
    const { session, progress, ctx } = startedRun();
    const r = reduce(
      session,
      { kind: 'execute_action', action_id: 'self_study', location_id: 'lib' },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      const run = r.session.run;
      expect(run.skills.academic).toBe(5);
      expect(run.personality_vector.social).toBe(-3);
      expect(run.resources.time).toBe(3);
      expect(run.action_log).toHaveLength(1);
      expect(run.last_action_id).toBe('self_study');
    }
  });

  test('rejects insufficient resource', () => {
    const { session, progress, ctx } = startedRun();
    // Drain time first
    const drained = (() => {
      let s = session;
      let p = progress;
      for (let i = 0; i < 4; i++) {
        const r = reduce(
          s,
          { kind: 'execute_action', action_id: 'rest', location_id: 'lib' },
          { ...ctx, progress: p },
        );
        if (!r.ok) throw new Error('drain failed');
        s = r.session;
        p = r.progress;
      }
      return { s, p };
    })();
    const r = reduce(
      drained.s,
      { kind: 'execute_action', action_id: 'self_study', location_id: 'lib' },
      { ...ctx, progress: drained.p },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('resource_insufficient');
  });

  test('rejects action not at location', () => {
    const { session, progress, ctx } = startedRun();
    const r = reduce(
      session,
      { kind: 'execute_action', action_id: 'self_study', location_id: 'shop' },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });
});

describe('event firing + select_choice', () => {
  test('forced scan fires each still-eligible forced event at most once per scan', () => {
    const events = new Map<string, Event>();
    events.set(
      'ev_always',
      makeEvent({
        id: 'ev_always',
        forced: true,
        trigger: { type: 'and', conditions: [] },
        outcomes: [{ kind: 'skill_add', skill_id: 'academic', amount: 1 }],
      }),
    );

    const content = makeContent({ events });
    content.characters.set('hero', makeProtagonist());
    content.locations.set('lib', makeLocation('lib', []));

    const universe = makeUniverse();
    const ctx: ReducerContext = {
      universe,
      content,
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };

    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup failed');
      session = r.session;
      progress = r.progress;
    }

    expect(session.kind).toBe('in_run');
    if (session.kind === 'in_run') {
      expect(session.run.event_log.filter((e) => e.event_id === 'ev_always')).toHaveLength(1);
      expect(session.run.skills.academic).toBe(1);
    }
  });

  test('natural event with probability 1 fires after action; choice resolves', () => {
    const events = new Map<string, Event>();
    events.set(
      'ev_meet',
      makeEvent({
        id: 'ev_meet',
        trigger: { type: 'last_action_was', action_id: 'self_study' },
        probability: 1,
        once_per_run: true,
        choices: [
          {
            id: 'ch_say_hi',
            text: 'Say hi',
            effects: [{ kind: 'relationship_add', character_id: 'chen', amount: 10 }],
          },
        ],
      }),
    );

    const content = makeContent();
    for (const [k, v] of events) content.events.set(k, v);

    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    characters.set('chen', makeNpc('chen'));
    for (const [k, v] of characters) content.characters.set(k, v);

    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', ['self_study']));
    for (const [k, v] of locations) content.locations.set(k, v);

    const actions = new Map<string, Action>();
    actions.set('self_study', makeAction('self_study', { resource_costs: { time: 1 } }));
    for (const [k, v] of actions) content.actions.set(k, v);

    const universe = makeUniverse();
    const ctx: ReducerContext = {
      universe,
      content,
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };

    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup failed');
      session = r.session;
      progress = r.progress;
    }

    const afterAction = reduce(
      session,
      { kind: 'execute_action', action_id: 'self_study', location_id: 'lib' },
      { ...ctx, progress },
    );
    expect(afterAction.ok).toBe(true);
    if (afterAction.ok && afterAction.session.kind === 'in_run') {
      expect(afterAction.session.run.ongoing_event?.event_id).toBe('ev_meet');
    }

    // Resolve choice
    const afterChoice = reduce(
      afterAction.session,
      { kind: 'select_choice', event_id: 'ev_meet', choice_id: 'ch_say_hi' },
      { ...ctx, progress: afterAction.progress },
    );
    expect(afterChoice.ok).toBe(true);
    if (afterChoice.ok && afterChoice.session.kind === 'in_run') {
      expect(afterChoice.session.run.ongoing_event).toBeUndefined();
      expect(afterChoice.session.run.relationships.chen).toBe(10);
      expect(afterChoice.session.run.event_log[0]?.choice_id).toBe('ch_say_hi');
    }
  });
});

describe('end_turn + run-end', () => {
  test('end_turn advances into the next day at starting_location_id', () => {
    const content = makeContent();
    content.characters.set('hero', makeProtagonist());
    content.locations.set('lib', makeLocation('lib', []));
    content.locations.set('forest', makeLocation('forest', []));

    const universe = makeUniverse({ starting_location_id: 'lib' });
    const ctx: ReducerContext = {
      universe,
      content,
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };

    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup');
      session = r.session;
      progress = r.progress;
    }
    if (session.kind !== 'in_run') throw new Error('not in_run');
    session = { ...session, run: { ...session.run, current_location_id: 'forest' } };

    const r = reduce(session, { kind: 'end_turn' }, { ...ctx, progress });
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_turn).toBe(2);
      expect(r.session.run.current_location_id).toBe('lib');
    }
  });

  test('end_turn advances; last turn end -> run_ended', () => {
    const endings = new Map<string, Ending>();
    endings.set('ending_default', {
      id: 'ending_default',
      name: 'Default',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: -1000,
    });
    const content = makeContent();
    for (const [k, v] of endings) content.endings.set(k, v);

    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    for (const [k, v] of characters) content.characters.set(k, v);

    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', []));
    for (const [k, v] of locations) content.locations.set(k, v);

    const universe = makeUniverse({
      turn: {
        unit_label: 'w',
        total_turns: 3,
        default_phase: { id: 'g', name: 'G' },
        phase_markers: [],
      },
    });
    const ctx: ReducerContext = {
      universe,
      content,
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };

    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup');
      session = r.session;
      progress = r.progress;
    }

    // Turn 1 -> 2
    let r = reduce(session, { kind: 'end_turn' }, { ...ctx, progress });
    expect(r.ok && r.session.kind === 'in_run').toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_turn).toBe(2);
      session = r.session;
      progress = r.progress;
    }

    // Turn 2 -> 3
    r = reduce(session, { kind: 'end_turn' }, { ...ctx, progress });
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_turn).toBe(3);
      session = r.session;
      progress = r.progress;
    }

    // Turn 3 -> run_ended
    r = reduce(session, { kind: 'end_turn' }, { ...ctx, progress });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.session.kind).toBe('run_ended');
      if (r.session.kind === 'run_ended') {
        expect(r.session.ending_id).toBe('ending_default');
        expect(r.progress.unlocked_endings).toContain('ending_default');
        expect(r.progress.run_history).toHaveLength(1);
        expect(r.progress.run_history[0]?.ending_id).toBe('ending_default');
      }
    }
  });
});

describe('replay determinism', () => {
  test('same intents + same seed = byte-equal final state', () => {
    const events = new Map<string, Event>();
    events.set(
      'ev_random',
      makeEvent({
        id: 'ev_random',
        trigger: { type: 'and', conditions: [] },
        probability: 0.5,
      }),
    );
    const endings = new Map<string, Ending>();
    endings.set('end_default', {
      id: 'end_default',
      name: 'D',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 0,
    });

    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', ['rest']));
    const actions = new Map<string, Action>();
    actions.set('rest', makeAction('rest', { resource_costs: { time: 1 } }));

    const content = makeContent();
    for (const [k, v] of events) content.events.set(k, v);
    for (const [k, v] of endings) content.endings.set(k, v);
    for (const [k, v] of characters) content.characters.set(k, v);
    for (const [k, v] of locations) content.locations.set(k, v);
    for (const [k, v] of actions) content.actions.set(k, v);

    const universe = makeUniverse({
      turn: {
        unit_label: 'w',
        total_turns: 2,
        default_phase: { id: 'g', name: 'G' },
        phase_markers: [],
      },
    });

    const intents = [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 999 },
      { kind: 'execute_action' as const, action_id: 'rest', location_id: 'lib' },
      { kind: 'end_turn' as const },
      { kind: 'execute_action' as const, action_id: 'rest', location_id: 'lib' },
      { kind: 'end_turn' as const },
    ];

    function run() {
      const ctx: ReducerContext = {
        universe,
        content,
        progress: makeFreshProgress(universe.id),
        content_snapshot_hash: 'h',
      };
      let session: SessionState = startNewRun();
      let progress = ctx.progress;
      for (const intent of intents) {
        const r = reduce(session, intent, { ...ctx, progress });
        if (!r.ok) throw new Error(JSON.stringify(r.error));
        session = r.session;
        progress = r.progress;
      }
      return { session, progress };
    }

    const a = run();
    const b = run();
    expect(JSON.stringify(a.session)).toBe(JSON.stringify(b.session));
    expect(JSON.stringify(a.progress)).toBe(JSON.stringify(b.progress));
  });
});

// ----------------------------------------------------------------------
// Reducer validation fixes (handoff-2026-05-11)
// ----------------------------------------------------------------------

describe('location.discoverability enforcement', () => {
  test('hidden location rejects execute_action with condition_failed', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', ['rest']));
    const secret: Location = {
      ...makeLocation('vault', ['rest']),
      discoverability: { type: 'flag_set', flag: 'open_vault' },
    };
    locations.set('vault', secret);
    const actions = new Map<string, Action>();
    actions.set('rest', makeAction('rest', { resource_costs: { time: 1 } }));

    const universe = makeUniverse();
    const ctx: ReducerContext = {
      universe,
      content: makeContent({ characters, locations, actions }),
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };
    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup');
      session = r.session;
      progress = r.progress;
    }
    const r = reduce(
      session,
      { kind: 'execute_action', action_id: 'rest', location_id: 'vault' },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('condition_failed');
      if (r.error.code === 'condition_failed') {
        expect(r.error.condition_path).toBe('location.discoverability');
      }
    }
  });
});

describe('select_items validation', () => {
  function loadoutItem(id: string): Item {
    return {
      id,
      name: id,
      description: '',
      activation: { kind: 'loadout', effects: [] },
    };
  }
  function consumableItem(id: string): Item {
    return {
      id,
      name: id,
      description: '',
      activation: { kind: 'consumable', effects: [] },
    };
  }
  function setupCtx(opts: { items: Item[]; unlocked: string[]; maxSlots: number }): ReducerContext {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const itemsMap = new Map<string, Item>();
    for (const it of opts.items) itemsMap.set(it.id, it);
    const universe = makeUniverse({
      pre_run_setup_steps: [
        { kind: 'select_protagonist' },
        { kind: 'select_items', max_slots: opts.maxSlots },
        { kind: 'departure_confirmation' },
      ],
    });
    const progress = makeFreshProgress(universe.id);
    progress.unlocked_item_library = [...opts.unlocked];
    return {
      universe,
      content: makeContent({ characters, items: itemsMap }),
      progress,
      content_snapshot_hash: 'h',
    };
  }

  test('rejects unknown item id', () => {
    const ctx = setupCtx({ items: [], unlocked: [], maxSlots: 1 });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['ghost'] }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('content_not_found');
  });

  test('rejects non-loadout item', () => {
    const ctx = setupCtx({
      items: [consumableItem('potion')],
      unlocked: ['potion'],
      maxSlots: 1,
    });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['potion'] }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects item not in unlocked_item_library', () => {
    const ctx = setupCtx({ items: [loadoutItem('coin')], unlocked: [], maxSlots: 1 });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['coin'] }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects count exceeding max_slots', () => {
    const ctx = setupCtx({
      items: [loadoutItem('a'), loadoutItem('b')],
      unlocked: ['a', 'b'],
      maxSlots: 1,
    });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['a', 'b'] }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects duplicates', () => {
    const ctx = setupCtx({ items: [loadoutItem('a')], unlocked: ['a'], maxSlots: 2 });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['a', 'a'] }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('accepts valid loadout selection', () => {
    const ctx = setupCtx({ items: [loadoutItem('a')], unlocked: ['a'], maxSlots: 1 });
    const r = reduce(startNewRun(), { kind: 'select_items', item_ids: ['a'] }, ctx);
    expect(r.ok).toBe(true);
  });
});

describe('execute_action companion validation', () => {
  function setup(opts: { action?: Partial<Action>; companions?: Character[] }): {
    session: SessionState;
    progress: ReturnType<typeof makeFreshProgress>;
    ctx: ReducerContext;
  } {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    for (const c of opts.companions ?? []) characters.set(c.id, c);
    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', ['chat']));
    const actions = new Map<string, Action>();
    actions.set(
      'chat',
      makeAction('chat', {
        resource_costs: { time: 1 },
        prompts_companion: true,
        ...opts.action,
      }),
    );

    const universe = makeUniverse();
    const ctx: ReducerContext = {
      universe,
      content: makeContent({ characters, locations, actions }),
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };
    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error('setup');
      session = r.session;
      progress = r.progress;
    }
    return { session, progress, ctx };
  }

  test('rejects companion ids when action does not prompt_companion', () => {
    const { session, progress, ctx } = setup({
      action: { prompts_companion: false },
      companions: [makeNpc('chen')],
    });
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['chen'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects unknown companion id', () => {
    const { session, progress, ctx } = setup({});
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['ghost'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('content_not_found');
  });

  test('rejects active protagonist as companion', () => {
    const { session, progress, ctx } = setup({ companions: [makeNpc('chen')] });
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['hero'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects duplicate companion ids', () => {
    const { session, progress, ctx } = setup({ companions: [makeNpc('chen')] });
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['chen', 'chen'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('rejects companion failing availability', () => {
    const chen: Character = {
      ...makeNpc('chen'),
      availability: { type: 'flag_set', flag: 'unlocked' },
    };
    const { session, progress, ctx } = setup({ companions: [chen] });
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['chen'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('condition_failed');
      if (r.error.code === 'condition_failed') {
        expect(r.error.condition_path).toBe('character.availability:chen');
      }
    }
  });

  test('accepts valid companion ids', () => {
    const { session, progress, ctx } = setup({ companions: [makeNpc('chen')] });
    const r = reduce(
      session,
      {
        kind: 'execute_action',
        action_id: 'chat',
        location_id: 'lib',
        companion_character_ids: ['chen'],
      },
      { ...ctx, progress },
    );
    expect(r.ok).toBe(true);
  });
});

describe('universe_completion update at run end', () => {
  test('resolveRunEnd recomputes universe_completion totals + unlocks', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('lib', makeLocation('lib', ['rest']));
    const actions = new Map<string, Action>();
    actions.set('rest', makeAction('rest', { resource_costs: { time: 1 } }));
    const endings = new Map<string, Ending>();
    const fallback: Ending = {
      id: 'fallback',
      name: 'Fallback',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 0,
    };
    const second: Ending = {
      id: 'rare',
      name: 'Rare',
      description: '',
      trigger: { type: 'flag_set', flag: 'never_set' },
      priority: 10,
    };
    endings.set('fallback', fallback);
    endings.set('rare', second);

    const universe = makeUniverse({ turn: { ...makeUniverse().turn, total_turns: 1 } });
    const ctx: ReducerContext = {
      universe,
      content: makeContent({ characters, locations, actions, endings }),
      progress: makeFreshProgress(universe.id),
      content_snapshot_hash: 'h',
    };
    let session: SessionState = startNewRun();
    let progress = ctx.progress;
    for (const intent of [
      { kind: 'select_protagonist' as const, protagonist_id: 'hero' },
      { kind: 'select_items' as const, item_ids: [] },
      { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
      { kind: 'end_turn' as const },
    ]) {
      const r = reduce(session, intent, { ...ctx, progress });
      if (!r.ok) throw new Error(`setup ${intent.kind}: ${JSON.stringify(r.error)}`);
      session = r.session;
      progress = r.progress;
    }
    expect(session.kind).toBe('run_ended');
    const uc = progress.universe_completion[universe.id];
    expect(uc).toBeDefined();
    if (!uc) return;
    expect(uc.total_endings).toBe(2);
    expect(uc.unlocked_endings).toContain('fallback');
    expect(uc.total_items).toBe(0);
    expect(uc.total_achievements).toBe(0);
  });
});
