/**
 * Effect — pure mutation applied to (RunState, PlayerProgress).
 * Used by Choice.effects, Event.outcomes, Item.effects, etc.
 * See docs/content_authoring.md for usage guidelines.
 */
export type Effect =
  | { kind: 'resource_add'; resource_id: string; amount: number }
  | { kind: 'resource_set'; resource_id: string; value: number }
  | {
      kind: 'resource_max_modifier';
      resource_id: string;
      delta: number;
      duration: 'this_run' | 'this_turn';
    }
  | {
      kind: 'resource_per_turn_modifier';
      resource_id: string;
      delta: number;
      duration: 'this_run' | 'this_turn';
    }

  | { kind: 'personality_impact'; axis_id: string; amount: number }

  | { kind: 'skill_add'; skill_id: string; amount: number }
  | { kind: 'skill_set'; skill_id: string; value: number }

  | { kind: 'reputation_add'; circle_id: string; amount: number }
  | { kind: 'reputation_set'; circle_id: string; value: number }

  | { kind: 'relationship_add'; character_id: string; amount: number }
  | { kind: 'relationship_set'; character_id: string; value: number }
  | { kind: 'relationship_add_companions'; amount: number }
  | { kind: 'relationship_set_companions'; value: number }

  | { kind: 'flag_set'; flag: string }
  | { kind: 'flag_clear'; flag: string }

  | { kind: 'item_grant'; item_id: string }
  | { kind: 'item_consume'; item_id: string }

  | { kind: 'queue_event'; event_id: string }

  | { kind: 'unlock_item'; item_id: string }

  | { kind: 'custom'; effect_id: string; args?: Record<string, unknown> };
