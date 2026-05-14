/**
 * Condition — pure predicate over (RunState, PlayerProgress).
 * Used by Event.trigger, Choice.requires, Achievement.unlock_conditions, etc.
 * See docs/content_authoring.md for usage guidelines.
 */
export type Condition =
  | { type: 'and'; conditions: Condition[] }
  | { type: 'or'; conditions: Condition[] }
  | { type: 'not'; condition: Condition }
  | { type: 'turn_in_range'; from?: number; to?: number }
  | { type: 'phase'; phase_id: string }
  | { type: 'personality_in_range'; axis_id: string; min?: number; max?: number }
  | { type: 'skill_in_range'; skill_id: string; min?: number; max?: number }
  | { type: 'relationship_in_range'; character_id: string; min?: number; max?: number }
  | { type: 'reputation_in_range'; circle_id: string; min?: number; max?: number }
  | { type: 'resource_in_range'; resource_id: string; min?: number; max?: number }
  | { type: 'at_location'; location_id: string }
  | { type: 'at_location_with_tag'; tag: string }
  | { type: 'last_action_was'; action_id: string }
  | { type: 'last_companion_was'; character_id: string }
  | { type: 'protagonist_is'; protagonist_id: string }
  | { type: 'protagonist_gender_is'; gender: string }
  | { type: 'protagonist_age_in_range'; min?: number; max?: number }
  | { type: 'flag_set'; flag: string }
  | { type: 'flag_not_set'; flag: string }
  | { type: 'event_seen_this_run'; event_id: string }
  | { type: 'event_seen_ever'; event_id: string }
  | { type: 'achievement_unlocked'; achievement_id: string }
  | { type: 'runs_completed_in_range'; min?: number; max?: number }
  | { type: 'item_in_loadout'; item_id: string }
  | { type: 'item_in_inventory'; item_id: string }
  | { type: 'custom'; predicate_id: string; args?: Record<string, unknown> };
