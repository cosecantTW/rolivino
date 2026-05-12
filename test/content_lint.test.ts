import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintContent } from '../src/engine/content_lint';
import { loadContent } from '../src/engine/content_loader';
import type { Achievement } from '../src/types/achievement';
import type { Action } from '../src/types/action';
import type { Character } from '../src/types/character';
import type { ContentLibrary } from '../src/types/content';
import type { Ending } from '../src/types/ending';
import type { Event } from '../src/types/event';
import type { Item } from '../src/types/item';
import type { Location } from '../src/types/location';
import type { Shop } from '../src/types/shop';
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
    reputation_circles: [{ id: 'peers', name: 'Peers' }],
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

function emptyContent(): ContentLibrary {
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

describe('lintContent — recursive id reference checks', () => {
  test('event trigger with unknown skill_id surfaces error', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_test',
      title: 'X',
      trigger: { type: 'skill_in_range', skill_id: 'nonexistent', min: 10 },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    const errors = diags.filter((d) => d.severity === 'error');
    expect(errors.some((e) => e.message.includes('nonexistent'))).toBe(true);
  });

  test('choice.effects relationship_add unknown character surfaces error', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_test',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
      choices: [
        {
          id: 'c1',
          text: 'X',
          effects: [{ kind: 'relationship_add', character_id: 'ghost', amount: 10 }],
        },
      ],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('ghost'))).toBe(true);
  });

  test('nested AND/OR/NOT walked recursively', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_nested',
      title: 'X',
      trigger: {
        type: 'and',
        conditions: [
          {
            type: 'or',
            conditions: [
              { type: 'not', condition: { type: 'at_location', location_id: 'ghost_loc' } },
            ],
          },
        ],
      },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('ghost_loc'))).toBe(true);
  });

  test('valid references do not produce errors', () => {
    const content = emptyContent();
    const loc: Location = {
      id: 'lib',
      name: 'Lib',
      position: { x: 0, y: 0 },
      background_image: 'lib.png',
      available_action_ids: [],
    };
    content.locations.set(loc.id, loc);
    const ev: Event = {
      id: 'ev_ok',
      title: 'X',
      trigger: { type: 'at_location', location_id: 'lib' },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.filter((d) => d.severity === 'error')).toHaveLength(0);
  });
});

describe('loadContent — location connection validation', () => {
  test('unknown connection target surfaces an error diagnostic', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rolivino-connection-lint-'));
    try {
      mkdirSync(join(dir, 'characters'));
      mkdirSync(join(dir, 'locations'));
      writeFileSync(
        join(dir, 'universe.json'),
        JSON.stringify(makeUniverse({ starting_location_id: 'lib' })),
      );
      writeFileSync(
        join(dir, 'characters', 'hero.json'),
        JSON.stringify({
          id: 'hero',
          display_name: 'Hero',
          short_description: '',
          is_protagonist: true,
          portraits: { neutral: 'hero.png' },
        }),
      );
      writeFileSync(
        join(dir, 'locations', 'lib.json'),
        JSON.stringify({
          id: 'lib',
          name: 'Library',
          background_image: 'lib.png',
          available_action_ids: [],
          connections: [{ to_location_id: 'ghost', button_position: { x: 0.5, y: 0.5 } }],
        }),
      );

      const loaded = await loadContent(dir);
      expect(
        loaded.diagnostics.some(
          (d) => d.severity === 'error' && d.message.includes('unknown location "ghost"'),
        ),
      ).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('lintContent — personality gating rule', () => {
  test('personality_in_range in choice.requires warns', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_x',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
      choices: [
        {
          id: 'c1',
          text: 'X',
          requires: { type: 'personality_in_range', axis_id: 'social', min: 50 },
        },
      ],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(
      diags.some(
        (d) => d.severity === 'warning' && d.message.includes('personality should remain passive'),
      ),
    ).toBe(true);
  });

  test('personality_in_range inside reaction_rules does not warn', () => {
    const content = emptyContent();
    const c: Character = {
      id: 'npc',
      display_name: 'NPC',
      short_description: '',
      portraits: { neutral: 'a.png' },
      reaction_rules: [
        { when: { type: 'personality_in_range', axis_id: 'social', min: 50 }, tone: 'warm' },
      ],
    };
    content.characters.set(c.id, c);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('personality should remain passive'))).toBe(false);
  });

  test('personality_in_range inside ending.trigger does not warn', () => {
    const content = emptyContent();
    const end: Ending = {
      id: 'happy',
      name: 'Happy',
      description: '',
      trigger: { type: 'personality_in_range', axis_id: 'social', min: 50 },
      priority: 0,
    };
    content.endings.set(end.id, end);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('personality should remain passive'))).toBe(false);
  });
});

describe('lintContent — loadout item gating restrictions', () => {
  test('loadout item with flag_set effect warns', () => {
    const content = emptyContent();
    const item: Item = {
      id: 'amulet',
      name: 'Amulet',
      description: '',
      activation: { kind: 'loadout', effects: [{ kind: 'flag_set', flag: 'special' }] },
    };
    content.items.set(item.id, item);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('introduces story gating'))).toBe(true);
  });

  test('loadout item with mechanical buff only does not warn', () => {
    const content = emptyContent();
    const item: Item = {
      id: 'coin',
      name: 'Coin',
      description: '',
      activation: {
        kind: 'loadout',
        effects: [
          {
            kind: 'resource_per_turn_modifier',
            resource_id: 'time',
            delta: 1,
            duration: 'this_run',
          },
        ],
      },
    };
    content.items.set(item.id, item);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('introduces story gating'))).toBe(false);
  });

  test('consumable with flag_set effect is allowed', () => {
    const content = emptyContent();
    const item: Item = {
      id: 'token',
      name: 'Token',
      description: '',
      activation: { kind: 'consumable', effects: [{ kind: 'flag_set', flag: 'used_token' }] },
    };
    content.items.set(item.id, item);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('introduces story gating'))).toBe(false);
  });
});

describe('lintContent — companion effect rules', () => {
  test('relationship_add_companions in action without prompts_companion warns', () => {
    const content = emptyContent();
    const a: Action = {
      id: 'chat',
      label: 'Chat',
      effects: [{ kind: 'relationship_add_companions', amount: 5 }],
    };
    content.actions.set(a.id, a);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('prompts_companion'))).toBe(true);
  });

  test('relationship_add_companions in action with prompts_companion does not warn', () => {
    const content = emptyContent();
    const a: Action = {
      id: 'chat',
      label: 'Chat',
      prompts_companion: true,
      effects: [{ kind: 'relationship_add_companions', amount: 5 }],
    };
    content.actions.set(a.id, a);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('prompts_companion'))).toBe(false);
  });

  test('relationship_add_companions in choice.effects warns', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_x',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
      choices: [
        {
          id: 'c1',
          text: 'X',
          effects: [{ kind: 'relationship_add_companions', amount: 5 }],
        },
      ],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('companion-targeted'))).toBe(true);
  });
});

describe('lintContent — event naming convention', () => {
  test('event without ev_ prefix warns when enforceEventNaming=true', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'meet_chen',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content, { enforceEventNaming: true });
    expect(diags.some((d) => d.message.includes('ev_'))).toBe(true);
  });

  test('event id with ev_ prefix does not warn', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_meet_chen',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content, { enforceEventNaming: true });
    expect(diags.some((d) => d.message.includes('ev_'))).toBe(false);
  });

  test('naming check is off by default', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'meet_chen',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.message.includes('naming convention'))).toBe(false);
  });
});

describe('lintContent — shop rules', () => {
  test('shop listing with loadout item errors', () => {
    const content = emptyContent();
    const item: Item = {
      id: 'loot',
      name: 'Loot',
      description: '',
      activation: { kind: 'loadout', effects: [] },
    };
    content.items.set(item.id, item);
    const shop: Shop = {
      id: 'shop1',
      name: 'Shop',
      listings: [{ item_id: 'loot', price: { resource_id: 'money', amount: 10 } }],
    };
    content.shops.set(shop.id, shop);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('loadout'))).toBe(true);
  });

  test('shop listing with unknown price.resource_id errors', () => {
    const content = emptyContent();
    const item: Item = {
      id: 'pot',
      name: 'Pot',
      description: '',
      activation: { kind: 'consumable', effects: [] },
    };
    content.items.set(item.id, item);
    const shop: Shop = {
      id: 'shop1',
      name: 'Shop',
      listings: [{ item_id: 'pot', price: { resource_id: 'ghost_res', amount: 10 } }],
    };
    content.shops.set(shop.id, shop);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('ghost_res'))).toBe(true);
  });
});

describe('lintContent — custom handler aggregation', () => {
  test('custom predicate id surfaces in warning', () => {
    const content = emptyContent();
    const ach: Achievement = {
      id: 'ach1',
      name: 'A',
      description: '',
      unlock_conditions: { type: 'custom', predicate_id: 'my_pred' },
    };
    content.achievements.set(ach.id, ach);

    const diags = lintContent(makeUniverse(), content);
    expect(
      diags.some((d) => d.source === 'custom-handlers' && d.message.includes('predicate:my_pred')),
    ).toBe(true);
  });

  test('custom effect id surfaces in warning', () => {
    const content = emptyContent();
    const a: Action = {
      id: 'act1',
      label: 'X',
      effects: [{ kind: 'custom', effect_id: 'my_effect' }],
    };
    content.actions.set(a.id, a);

    const diags = lintContent(makeUniverse(), content);
    expect(
      diags.some((d) => d.source === 'custom-handlers' && d.message.includes('effect:my_effect')),
    ).toBe(true);
  });
});

describe('lintContent — scene speaker + portrait_state', () => {
  test('unknown speaker errors', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_x',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [{ speaker: 'ghost', text: 'Hi' }],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('ghost'))).toBe(true);
  });

  test('portrait_state not in character.portraits errors', () => {
    const content = emptyContent();
    const c: Character = {
      id: 'sage',
      display_name: 'Sage',
      short_description: '',
      portraits: { neutral: 'sage.png' },
    };
    content.characters.set(c.id, c);
    const ev: Event = {
      id: 'ev_x',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [{ speaker: 'sage', portrait_state: 'angry', text: 'Hi' }],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('angry'))).toBe(true);
  });

  test('narrator speaker is allowed', () => {
    const content = emptyContent();
    const ev: Event = {
      id: 'ev_x',
      title: 'X',
      trigger: { type: 'and', conditions: [] },
      scenes: [{ speaker: 'narrator', text: 'Hi' }],
    };
    content.events.set(ev.id, ev);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('narrator'))).toBe(false);
  });
});

describe('lintContent — ending score_formula refs', () => {
  test('unknown axis in score_formula.personality errors', () => {
    const content = emptyContent();
    const end: Ending = {
      id: 'end1',
      name: 'X',
      description: '',
      trigger: { type: 'and', conditions: [] },
      priority: 0,
      score_formula: { personality: { ghost_axis: 1.0 } },
    };
    content.endings.set(end.id, end);

    const diags = lintContent(makeUniverse(), content);
    expect(diags.some((d) => d.severity === 'error' && d.message.includes('ghost_axis'))).toBe(
      true,
    );
  });
});
