/**
 * move_to_location reducer tests.
 */

import { describe, expect, test } from 'bun:test';
import { makeFreshProgress, reduce, startNewRun } from '../src/engine/reducer';
import type { Character } from '../src/types/character';
import type { ContentLibrary } from '../src/types/content';
import type { ReducerContext, SessionState } from '../src/types/intent';
import type { Location } from '../src/types/location';
import type { Universe } from '../src/types/universe';

function makeUniverse(): Universe {
  return {
    id: 'u',
    name: 'U',
    description: '',
    schema_version: 1,
    content_version: 1,
    turn: {
      unit_label: 'd',
      total_turns: 3,
      default_phase: { id: 'g', name: 'General' },
      phase_markers: [],
    },
    personality_dimensions: [],
    skill_types: [],
    reputation_circles: [],
    resource_types: [{ id: 'time', label: 'T', per_turn_amount: 4, max: 4 }],
    constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
    pre_run_setup_steps: [{ kind: 'select_protagonist' }, { kind: 'departure_confirmation' }],
    starting_location_id: 'plaza',
    descriptors: { skill: [], relationship: [], reputation: [] },
    themes: { default: { id: 'default', display_name: 'D', tokens: {} } },
  };
}

function makeProtagonist(): Character {
  return {
    id: 'hero',
    display_name: 'Hero',
    short_description: '',
    is_protagonist: true,
    portraits: { neutral: 'hero.png' },
  };
}

function makeLocation(id: string, opts: Partial<Location> = {}): Location {
  return {
    id,
    name: id,
    background_image: `${id}.png`,
    available_action_ids: [],
    ...opts,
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
  for (const k of Object.keys(over) as (keyof ContentLibrary)[]) {
    // biome-ignore lint/suspicious/noExplicitAny: lazy assign in test helper
    if (over[k]) (lib as any)[k] = over[k];
  }
  return lib;
}

function startInRun(content: ContentLibrary, universe = makeUniverse()) {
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
    { kind: 'confirm_departure' as const, initial_rng_seed: 1 },
  ]) {
    const r = reduce(session, intent, { ...ctx, progress });
    if (!r.ok) throw new Error(`setup: ${JSON.stringify(r.error)}`);
    session = r.session;
    progress = r.progress;
  }
  return { session, progress, ctx };
}

describe('move_to_location', () => {
  test('allows a connected move and updates current_location_id', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set(
      'plaza',
      makeLocation('plaza', {
        connections: [{ to_location_id: 'guild', button_position: { x: 0.5, y: 0.5 } }],
      }),
    );
    locations.set('guild', makeLocation('guild'));
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    const r = reduce(
      ctx.session,
      { kind: 'move_to_location', location_id: 'guild' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_location_id).toBe('guild');
      // No resource cost
      expect(r.session.run.resources.time).toBe(4);
    }
  });

  test('rejects an unconnected move when connections are declared', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('plaza', makeLocation('plaza', { connections: [] }));
    locations.set('guild', makeLocation('guild'));
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    const r = reduce(
      ctx.session,
      { kind: 'move_to_location', location_id: 'guild' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_intent');
  });

  test('allows any move when connections is undefined (back-compat)', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('plaza', makeLocation('plaza'));
    locations.set('guild', makeLocation('guild'));
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    const r = reduce(
      ctx.session,
      { kind: 'move_to_location', location_id: 'guild' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(true);
  });

  test('rejects unknown location with content_not_found', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set('plaza', makeLocation('plaza'));
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    const r = reduce(
      ctx.session,
      { kind: 'move_to_location', location_id: 'ghost' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('content_not_found');
  });

  test('rejects movement during an ongoing event', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set(
      'plaza',
      makeLocation('plaza', {
        connections: [{ to_location_id: 'guild', button_position: { x: 0.5, y: 0.5 } }],
      }),
    );
    locations.set('guild', makeLocation('guild'));
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    // Synthesise an ongoing event on the run; we only need the flag for the guard.
    const sessionWithEvent: SessionState = {
      ...ctx.session,
      run: { ...ctx.session.run, ongoing_event: { event_id: 'ev_dummy' } },
    };
    const r = reduce(
      sessionWithEvent,
      { kind: 'move_to_location', location_id: 'guild' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_state_transition');
  });

  test('rejects moves to locations failing discoverability', () => {
    const characters = new Map<string, Character>();
    characters.set('hero', makeProtagonist());
    const locations = new Map<string, Location>();
    locations.set(
      'plaza',
      makeLocation('plaza', {
        connections: [{ to_location_id: 'hidden', button_position: { x: 0.5, y: 0.5 } }],
      }),
    );
    locations.set(
      'hidden',
      makeLocation('hidden', { discoverability: { type: 'flag_set', flag: 'unlocked' } }),
    );
    const ctx = startInRun(makeContent({ characters, locations }));
    if (ctx.session.kind !== 'in_run') throw new Error('not in_run');

    const r = reduce(
      ctx.session,
      { kind: 'move_to_location', location_id: 'hidden' },
      { ...ctx.ctx, progress: ctx.progress },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('condition_failed');
  });
});
