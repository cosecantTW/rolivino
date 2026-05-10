import { describe, expect, test } from 'bun:test';
import { resolveTheme } from '../src/engine/theme';
import type { ContentLibrary } from '../src/types/content';
import type { Ending } from '../src/types/ending';
import type { PlayerProgress } from '../src/types/progress';
import type { Universe } from '../src/types/universe';

function makeUniverse(themeIds: string[] = ['default', 'scholarly', 'social']): Universe {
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
    themes: Object.fromEntries(themeIds.map((id) => [id, { id, display_name: id, tokens: {} }])),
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

function makeContent(endings: Ending[] = []): ContentLibrary {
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

describe('resolveTheme', () => {
  test('default when no ending', () => {
    expect(
      resolveTheme(null, {
        universe: makeUniverse(),
        content: makeContent(),
        progress: makeProgress(),
      }),
    ).toBe('default');
  });

  test('uses ending.trajectory_id when defined and present in universe.themes', () => {
    const ending: Ending = {
      id: 'scholar_ending',
      name: 'S',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 100,
      trajectory_id: 'scholarly',
    };
    expect(
      resolveTheme('scholar_ending', {
        universe: makeUniverse(),
        content: makeContent([ending]),
        progress: makeProgress(),
      }),
    ).toBe('scholarly');
  });

  test('falls back to default when trajectory_id missing from universe.themes', () => {
    const ending: Ending = {
      id: 'unknown',
      name: '',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 100,
      trajectory_id: 'gothic',
    };
    expect(
      resolveTheme('unknown', {
        universe: makeUniverse(),
        content: makeContent([ending]),
        progress: makeProgress(),
      }),
    ).toBe('default');
  });

  test('locked_theme overrides ending', () => {
    const ending: Ending = {
      id: 'social_ending',
      name: '',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 100,
      trajectory_id: 'social',
    };
    expect(
      resolveTheme('social_ending', {
        universe: makeUniverse(),
        content: makeContent([ending]),
        progress: makeProgress({ locked_theme_id: 'scholarly' }),
      }),
    ).toBe('scholarly');
  });

  test('locked_theme falls through if not in universe.themes', () => {
    expect(
      resolveTheme(null, {
        universe: makeUniverse(),
        content: makeContent(),
        progress: makeProgress({ locked_theme_id: 'invalid' }),
      }),
    ).toBe('default');
  });
});
