/**
 * end_turn_conversions: leftover resource on end_turn converts to another resource
 * before the standard turn advance + refill cycle.
 */

import { describe, expect, test } from 'bun:test';
import { makeFreshProgress, reduce, startNewRun } from '../src/engine/reducer';
import type { Character } from '../src/types/character';
import type { ContentLibrary } from '../src/types/content';
import type { ReducerContext, SessionState } from '../src/types/intent';
import type { Location } from '../src/types/location';
import type { EndTurnConversion, Universe } from '../src/types/universe';

function makeUniverse(conversions?: EndTurnConversion[]): Universe {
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
      end_turn_conversions: conversions,
    },
    personality_dimensions: [],
    skill_types: [],
    reputation_circles: [],
    resource_types: [
      // per_turn 0 + max 4: initial state starts at max but doesn't auto-refill,
      // letting tests stage exact pre-end_turn values via state synthesis.
      { id: 'time', label: 'T', per_turn_amount: 0, max: 4 },
      { id: 'stamina', label: 'S', per_turn_amount: 0, max: 100 },
    ],
    constants: { personality_resistance_along: 0.7, personality_resistance_against: 0.95 },
    pre_run_setup_steps: [{ kind: 'select_protagonist' }, { kind: 'departure_confirmation' }],
    starting_location_id: 'lib',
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
    portraits: { neutral: 'h.png' },
  };
}

function makeLocation(id: string): Location {
  return { id, name: id, background_image: `${id}.png`, available_action_ids: [] };
}

function makeContent(): ContentLibrary {
  const characters = new Map<string, Character>();
  characters.set('hero', makeProtagonist());
  const locations = new Map<string, Location>();
  locations.set('lib', makeLocation('lib'));
  return {
    events: new Map(),
    characters,
    locations,
    actions: new Map(),
    items: new Map(),
    achievements: new Map(),
    endings: new Map(),
    shops: new Map(),
  };
}

function startedSession(
  universe: Universe,
  overrideResources?: Record<string, number>,
): {
  session: Extract<SessionState, { kind: 'in_run' }>;
  ctx: ReducerContext;
} {
  const content = makeContent();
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
  if (session.kind !== 'in_run') throw new Error('not in_run');
  if (overrideResources) {
    session = {
      ...session,
      run: { ...session.run, resources: { ...session.run.resources, ...overrideResources } },
    };
  }
  return { session, ctx: { ...ctx, progress } };
}

describe('end_turn_conversions', () => {
  test('with no conversions defined, end_turn behaves identically', () => {
    const { session, ctx } = startedSession(makeUniverse(), { time: 4, stamina: 30 });
    const r = reduce(session, { kind: 'end_turn' }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_turn).toBe(2);
      // per_turn=0 in this fixture so no refill happened. time stays 4, stamina stays 30.
      expect(r.session.run.resources.time).toBe(4);
      expect(r.session.run.resources.stamina).toBe(30);
    }
  });

  test('converts leftover time → stamina at given rate', () => {
    const { session, ctx } = startedSession(
      makeUniverse([{ from_resource_id: 'time', to_resource_id: 'stamina', rate: 8 }]),
      { time: 4, stamina: 30 },
    );
    // Conversion: 4 time * 8 = 32 stamina → 30 + 32 = 62.
    // time zeroed, then turn-start has no refill (per_turn=0) so time stays 0.
    const r = reduce(session, { kind: 'end_turn' }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.current_turn).toBe(2);
      expect(r.session.run.resources.time).toBe(0);
      expect(r.session.run.resources.stamina).toBe(62);
    }
  });

  test('conversion clamps to to-resource effective max', () => {
    const { session, ctx } = startedSession(
      makeUniverse([{ from_resource_id: 'time', to_resource_id: 'stamina', rate: 100 }]),
      { time: 4, stamina: 30 },
    );
    // 4 * 100 = 400 → clamp to 100
    const r = reduce(session, { kind: 'end_turn' }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      expect(r.session.run.resources.stamina).toBe(100);
      expect(r.session.run.resources.time).toBe(0);
    }
  });

  test('no-op when from resource is already 0', () => {
    const { session, ctx } = startedSession(
      makeUniverse([{ from_resource_id: 'time', to_resource_id: 'stamina', rate: 8 }]),
      { time: 0, stamina: 30 },
    );
    const r = reduce(session, { kind: 'end_turn' }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'in_run') {
      // no conversion: stamina stays 30
      expect(r.session.run.resources.stamina).toBe(30);
    }
  });

  test('conversion runs before run-end resolution', () => {
    const u = makeUniverse([{ from_resource_id: 'time', to_resource_id: 'stamina', rate: 8 }]);
    const { session, ctx } = startedSession(
      { ...u, turn: { ...u.turn, total_turns: 1 } },
      { time: 4, stamina: 30 },
    );
    const r = reduce(session, { kind: 'end_turn' }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok && r.session.kind === 'run_ended') {
      expect(r.session.run.resources.stamina).toBe(62);
      expect(r.session.run.resources.time).toBe(0);
    }
  });
});
