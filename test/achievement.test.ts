import { describe, expect, test } from 'bun:test';
import { checkAchievements } from '../src/engine/achievement';
import type { ConditionContext } from '../src/engine/condition';
import type { Achievement } from '../src/types/achievement';
import type { ContentLibrary } from '../src/types/content';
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
    skills: { academic: 0 },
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

function makeAchievement(over: Partial<Achievement> & { id: string }): Achievement {
  return {
    name: over.id,
    description: '',
    unlock_conditions: { type: 'and', conditions: [] },
    ...over,
  };
}

function makeContent(achs: Achievement[]): ContentLibrary {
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
  for (const a of achs) lib.achievements.set(a.id, a);
  return lib;
}

function ctx(state: RunState, progress: PlayerProgress, content: ContentLibrary): ConditionContext {
  return { state, progress, universe: makeUniverse(), content };
}

describe('checkAchievements', () => {
  test('returns achievements whose conditions pass', () => {
    const achs = [
      makeAchievement({
        id: 'ach_studious',
        unlock_conditions: { type: 'skill_in_range', skill_id: 'academic', min: 60 },
      }),
      makeAchievement({
        id: 'ach_first_turn',
        unlock_conditions: { type: 'turn_in_range', from: 1, to: 1 },
      }),
    ];
    const r = checkAchievements(
      ctx(
        makeState({ skills: { academic: 70 }, current_turn: 1 }),
        makeProgress(),
        makeContent(achs),
      ),
    );
    expect(r.map((a) => a.id).sort()).toEqual(['ach_first_turn', 'ach_studious']);
  });

  test('skips already unlocked', () => {
    const achs = [
      makeAchievement({
        id: 'ach_studious',
        unlock_conditions: { type: 'skill_in_range', skill_id: 'academic', min: 60 },
      }),
    ];
    const r = checkAchievements(
      ctx(
        makeState({ skills: { academic: 70 } }),
        makeProgress({ unlocked_achievements: ['ach_studious'] }),
        makeContent(achs),
      ),
    );
    expect(r).toHaveLength(0);
  });

  test('returns empty when nothing matches', () => {
    const achs = [
      makeAchievement({
        id: 'ach_studious',
        unlock_conditions: { type: 'skill_in_range', skill_id: 'academic', min: 60 },
      }),
    ];
    const r = checkAchievements(
      ctx(makeState({ skills: { academic: 50 } }), makeProgress(), makeContent(achs)),
    );
    expect(r).toHaveLength(0);
  });
});
