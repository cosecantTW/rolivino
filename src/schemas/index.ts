/**
 * Zod schemas mirroring src/types/*.ts.
 * Used by ContentLoader for runtime validation of authored JSON content.
 *
 * Permissive on cross-references (string ids); ContentLoader does cross-reference checking
 * after schema validation passes.
 */

import { z } from 'zod';

// LocalizedString
export const LocalizedString = z.union([z.string(), z.record(z.string(), z.string())]);

// ---------- Condition ----------

const Condition: z.ZodType<unknown> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('and'), conditions: z.array(Condition) }),
    z.object({ type: z.literal('or'), conditions: z.array(Condition) }),
    z.object({ type: z.literal('not'), condition: Condition }),
    z.object({
      type: z.literal('turn_in_range'),
      from: z.number().optional(),
      to: z.number().optional(),
    }),
    z.object({ type: z.literal('phase'), phase_id: z.string() }),
    z.object({
      type: z.literal('personality_in_range'),
      axis_id: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({
      type: z.literal('skill_in_range'),
      skill_id: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({
      type: z.literal('relationship_in_range'),
      character_id: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({
      type: z.literal('reputation_in_range'),
      circle_id: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({
      type: z.literal('resource_in_range'),
      resource_id: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({ type: z.literal('at_location'), location_id: z.string() }),
    z.object({ type: z.literal('at_location_with_tag'), tag: z.string() }),
    z.object({ type: z.literal('last_action_was'), action_id: z.string() }),
    z.object({ type: z.literal('last_companion_was'), character_id: z.string() }),
    z.object({ type: z.literal('protagonist_is'), protagonist_id: z.string() }),
    z.object({ type: z.literal('protagonist_gender_is'), gender: z.string() }),
    z.object({
      type: z.literal('protagonist_age_in_range'),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({ type: z.literal('flag_set'), flag: z.string() }),
    z.object({ type: z.literal('flag_not_set'), flag: z.string() }),
    z.object({ type: z.literal('event_seen_this_run'), event_id: z.string() }),
    z.object({ type: z.literal('event_seen_ever'), event_id: z.string() }),
    z.object({ type: z.literal('achievement_unlocked'), achievement_id: z.string() }),
    z.object({
      type: z.literal('runs_completed_in_range'),
      min: z.number().optional(),
      max: z.number().optional(),
    }),
    z.object({ type: z.literal('item_in_loadout'), item_id: z.string() }),
    z.object({ type: z.literal('item_in_inventory'), item_id: z.string() }),
    z.object({
      type: z.literal('custom'),
      predicate_id: z.string(),
      args: z.record(z.string(), z.unknown()).optional(),
    }),
  ]),
);

// ---------- Effect ----------

export const Effect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('resource_add'), resource_id: z.string(), amount: z.number() }),
  z.object({ kind: z.literal('resource_set'), resource_id: z.string(), value: z.number() }),
  z.object({
    kind: z.literal('resource_max_modifier'),
    resource_id: z.string(),
    delta: z.number(),
    duration: z.enum(['this_run', 'this_turn']),
  }),
  z.object({
    kind: z.literal('resource_per_turn_modifier'),
    resource_id: z.string(),
    delta: z.number(),
    duration: z.enum(['this_run', 'this_turn']),
  }),
  z.object({ kind: z.literal('personality_impact'), axis_id: z.string(), amount: z.number() }),
  z.object({ kind: z.literal('skill_add'), skill_id: z.string(), amount: z.number() }),
  z.object({ kind: z.literal('skill_set'), skill_id: z.string(), value: z.number() }),
  z.object({ kind: z.literal('reputation_add'), circle_id: z.string(), amount: z.number() }),
  z.object({ kind: z.literal('reputation_set'), circle_id: z.string(), value: z.number() }),
  z.object({ kind: z.literal('relationship_add'), character_id: z.string(), amount: z.number() }),
  z.object({ kind: z.literal('relationship_set'), character_id: z.string(), value: z.number() }),
  z.object({ kind: z.literal('relationship_add_companions'), amount: z.number() }),
  z.object({ kind: z.literal('relationship_set_companions'), value: z.number() }),
  z.object({ kind: z.literal('flag_set'), flag: z.string() }),
  z.object({ kind: z.literal('flag_clear'), flag: z.string() }),
  z.object({ kind: z.literal('item_grant'), item_id: z.string() }),
  z.object({ kind: z.literal('item_consume'), item_id: z.string() }),
  z.object({ kind: z.literal('queue_event'), event_id: z.string() }),
  z.object({ kind: z.literal('unlock_item'), item_id: z.string() }),
  z.object({
    kind: z.literal('custom'),
    effect_id: z.string(),
    args: z.record(z.string(), z.unknown()).optional(),
  }),
]);

// ---------- Universe ----------

export const PreRunEffect = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('resource_per_turn_modifier'),
    resource_id: z.string(),
    delta: z.number(),
  }),
  z.object({
    kind: z.literal('resource_starting_modifier'),
    resource_id: z.string(),
    delta: z.number(),
  }),
  z.object({ kind: z.literal('skill_starting_modifier'), skill_id: z.string(), delta: z.number() }),
  z.object({
    kind: z.literal('reputation_starting_modifier'),
    circle_id: z.string(),
    delta: z.number(),
  }),
  z.object({ kind: z.literal('set_flag'), flag: z.string() }),
]);

export const PreRunSetupStep = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('select_protagonist') }),
  z.object({
    kind: z.literal('discrete_choice'),
    step_id: z.string(),
    title: LocalizedString,
    description: LocalizedString.optional(),
    options: z.array(
      z.object({
        id: z.string(),
        label: LocalizedString,
        description: LocalizedString.optional(),
        effects: z.array(PreRunEffect).optional(),
      }),
    ),
  }),
  z.object({ kind: z.literal('select_items'), max_slots: z.number() }),
  z.object({ kind: z.literal('departure_confirmation') }),
]);

export const Universe = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString,
  schema_version: z.number(),
  content_version: z.number(),
  turn: z.object({
    unit_label: LocalizedString,
    total_turns: z.number(),
    end_condition: Condition.optional(),
    default_phase: z.object({ id: z.string(), name: LocalizedString }),
    phase_markers: z.array(
      z.object({ id: z.string(), name: LocalizedString, from: z.number(), to: z.number() }),
    ),
    end_turn_conversions: z
      .array(
        z.object({
          from_resource_id: z.string(),
          to_resource_id: z.string(),
          rate: z.number(),
        }),
      )
      .optional(),
  }),
  personality_dimensions: z.array(
    z.object({
      axis_id: z.string(),
      pole_negative_label: LocalizedString,
      pole_positive_label: LocalizedString,
      initial_value: z.number(),
    }),
  ),
  skill_types: z.array(
    z.object({
      id: z.string(),
      label: LocalizedString,
      description: LocalizedString.optional(),
      initial_value: z.number(),
      max: z.number().optional(),
    }),
  ),
  reputation_circles: z.array(z.object({ id: z.string(), name: LocalizedString })),
  resource_types: z.array(
    z.object({
      id: z.string(),
      label: LocalizedString,
      per_turn_amount: z.number(),
      max: z.number().optional(),
      kind: z.enum(['time', 'bounded', 'unbounded']).optional(),
      color: z.string().optional(),
    }),
  ),
  constants: z.object({
    personality_resistance_along: z.number(),
    personality_resistance_against: z.number(),
  }),
  pre_run_setup_steps: z.array(PreRunSetupStep),
  starting_location_id: z.string(),
  descriptors: z.object({
    skill: z.array(z.object({ from: z.number(), label: LocalizedString })),
    relationship: z.array(z.object({ from: z.number(), label: LocalizedString })),
    reputation: z.array(z.object({ from: z.number(), label: LocalizedString })),
  }),
  themes: z.record(
    z.string(),
    z.object({
      id: z.string(),
      display_name: LocalizedString,
      tokens: z.record(z.string(), z.string()),
    }),
  ),
  ui_layout: z
    .object({
      dialog_box_position: z.enum(['bottom', 'right']).optional(),
      portrait_anchor: z.enum(['left', 'center', 'right']).optional(),
      portrait_scale: z.number().optional(),
      font_body: z.string().optional(),
      font_heading: z.string().optional(),
      custom_css: z.string().optional(),
    })
    .optional(),
});

// ---------- Content types ----------

export const Character = z.object({
  id: z.string(),
  display_name: LocalizedString,
  short_description: LocalizedString,
  is_protagonist: z.boolean().optional(),
  gender: z.string().optional(),
  age: z.number().optional(),
  base_personality: z.record(z.string(), z.number()).optional(),
  affiliated_circles: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  portraits: z.record(z.string(), z.string()),
  portrait_alts: z.record(z.string(), LocalizedString).optional(),
  availability: Condition.optional(),
  reaction_rules: z
    .array(
      z.object({
        when: Condition,
        tone: z.string(),
        extra_relationship_per_chat: z.number().optional(),
      }),
    )
    .optional(),
  starting_personality_bias: z.record(z.string(), z.number()).optional(),
  starting_relationships: z.record(z.string(), z.number()).optional(),
  starting_reputations: z.record(z.string(), z.number()).optional(),
  starting_skills: z.record(z.string(), z.number()).optional(),
});

export const Location = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString.optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  background_image: z.string(),
  background_alt: LocalizedString.optional(),
  tags: z.array(z.string()).optional(),
  discoverability: Condition.optional(),
  available_action_ids: z.array(z.string()),
  connections: z
    .array(
      z.object({
        to_location_id: z.string(),
        button_position: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
        label: LocalizedString.optional(),
      }),
    )
    .optional(),
  shop_id: z.string().optional(),
});

const Scene = z.object({
  speaker: z.string().optional(),
  text: LocalizedString,
  portrait_state: z.string().optional(),
  background_override: z.string().optional(),
  portrait_alt: LocalizedString.optional(),
  background_alt: LocalizedString.optional(),
});

export const Action = z.object({
  id: z.string(),
  label: LocalizedString,
  description: LocalizedString.optional(),
  availability: Condition.optional(),
  effect_hint: LocalizedString.optional(),
  unavailable_hint: LocalizedString.optional(),
  resource_costs: z.record(z.string(), z.number()).optional(),
  effects: z.array(Effect).optional(),
  result_scenes: z.array(Scene).optional(),
  prompts_companion: z.boolean().optional(),
  max_per_turn: z.number().optional(),
  tags: z.array(z.string()).optional(),
});

const Choice = z.object({
  id: z.string(),
  text: LocalizedString,
  requires: Condition.optional(),
  unmet_display: z.enum(['gray', 'hide']).optional(),
  unmet_hint: LocalizedString.optional(),
  effects: z.array(Effect).optional(),
  branch_to_event_id: z.string().optional(),
});

export const Event = z.object({
  id: z.string(),
  title: LocalizedString,
  trigger: Condition,
  forced: z.boolean().optional(),
  probability: z.number().optional(),
  once_per_run: z.boolean().optional(),
  once_per_save: z.boolean().optional(),
  max_occurrences_per_run: z.number().optional(),
  scenes: z.array(Scene),
  choices: z.array(Choice).optional(),
  outcomes: z.array(Effect).optional(),
  arc_id: z.string().optional(),
  sequence_index: z.number().optional(),
  tags: z.array(z.string()).optional(),
});

export const PassiveEffect = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('resource_max_modifier'),
    resource_id: z.string(),
    delta: z.number(),
  }),
  z.object({
    kind: z.literal('resource_per_turn_modifier'),
    resource_id: z.string(),
    delta: z.number(),
  }),
]);

export const ItemActivation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('loadout'), effects: z.array(Effect) }),
  z.object({
    kind: z.literal('passive'),
    effects: z.array(PassiveEffect),
    activation_conditions: Condition.optional(),
  }),
  z.object({ kind: z.literal('consumable'), effects: z.array(Effect) }),
]);

export const Item = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString,
  hint_when_locked: LocalizedString.optional(),
  icon: z.string().optional(),
  tags: z.array(z.string()).optional(),
  unique: z.boolean().optional(),
  default_price: z.object({ resource_id: z.string(), amount: z.number() }).optional(),
  activation: ItemActivation,
});

export const Achievement = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString,
  hint_when_locked: LocalizedString.optional(),
  unlock_conditions: Condition,
  rewards: z.array(Effect).optional(),
  tags: z.array(z.string()).optional(),
  icon: z.string().optional(),
});

export const ScoreFormula = z.object({
  base: z.number().optional(),
  personality: z.record(z.string(), z.number()).optional(),
  skills: z.record(z.string(), z.number()).optional(),
  relationships: z.record(z.string(), z.number()).optional(),
  reputations: z.record(z.string(), z.number()).optional(),
  flag_bonuses: z.record(z.string(), z.number()).optional(),
  custom: z
    .object({ formula_id: z.string(), args: z.record(z.string(), z.unknown()).optional() })
    .optional(),
});

export const Ending = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString,
  hint_when_locked: LocalizedString.optional(),
  trigger: Condition,
  priority: z.number(),
  score_formula: ScoreFormula.optional(),
  family: z.string().optional(),
  trajectory_id: z.string().optional(),
  rewards: z.array(Effect).optional(),
  reveal_scenes: z.array(Scene).optional(),
  tags: z.array(z.string()).optional(),
});

export const Shop = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString.optional(),
  listings: z.array(
    z.object({
      item_id: z.string(),
      price: z.object({ resource_id: z.string(), amount: z.number() }),
      availability: Condition.optional(),
    }),
  ),
});

export { Condition };

export const UniverseManifest = z.object({
  id: z.string(),
  name: LocalizedString,
  description: LocalizedString,
  author: z.string().optional(),
  version: z.string(),
  schema_version: z.number(),
  content_version: z.number(),
  supported_locales: z.array(z.string()),
  default_locale: z.string(),
  packed_at: z.number(),
  content_snapshot_hash: z.string(),
});
