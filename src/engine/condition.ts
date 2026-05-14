/**
 * ConditionEvaluator — pure predicate evaluator over (RunState, PlayerProgress).
 * Covers all 22 Condition kinds in src/types/condition.ts plus custom registry.
 */

import type { Condition } from '../types/condition';
import type { ContentLibrary } from '../types/content';
import type { PlayerProgress } from '../types/progress';
import type { RunState } from '../types/runstate';
import type { Universe } from '../types/universe';
import { getCurrentPhaseId } from './phase';

export type CustomPredicate = (
  state: RunState,
  progress: PlayerProgress,
  args: Record<string, unknown> | undefined,
) => boolean;

export interface ConditionContext {
  state: RunState;
  progress: PlayerProgress;
  universe: Universe;
  content: ContentLibrary;
  customPredicates?: Record<string, CustomPredicate>;
}

/** Inclusive numeric range check. Undefined min/max means unbounded on that side. */
function inRange(value: number, min?: number, max?: number): boolean {
  if (min !== undefined && value < min) return false;
  if (max !== undefined && value > max) return false;
  return true;
}

/** Evaluate a Condition. Throws on unregistered custom predicates. */
export function evaluateCondition(condition: Condition, ctx: ConditionContext): boolean {
  const { state, progress, universe, content } = ctx;

  switch (condition.type) {
    case 'and':
      return condition.conditions.every((c) => evaluateCondition(c, ctx));
    case 'or':
      return condition.conditions.some((c) => evaluateCondition(c, ctx));
    case 'not':
      return !evaluateCondition(condition.condition, ctx);

    case 'turn_in_range':
      return inRange(state.current_turn, condition.from, condition.to);
    case 'phase':
      return getCurrentPhaseId(state.current_turn, universe) === condition.phase_id;

    case 'personality_in_range':
      return inRange(
        state.personality_vector[condition.axis_id] ?? 0,
        condition.min,
        condition.max,
      );
    case 'skill_in_range':
      return inRange(state.skills[condition.skill_id] ?? 0, condition.min, condition.max);

    case 'relationship_in_range':
      return inRange(
        state.relationships[condition.character_id] ?? 0,
        condition.min,
        condition.max,
      );
    case 'reputation_in_range':
      return inRange(state.reputations[condition.circle_id] ?? 0, condition.min, condition.max);
    case 'resource_in_range':
      return inRange(state.resources[condition.resource_id] ?? 0, condition.min, condition.max);

    case 'at_location':
      return state.current_location_id === condition.location_id;
    case 'at_location_with_tag': {
      const loc = content.locations.get(state.current_location_id);
      return loc?.tags?.includes(condition.tag) ?? false;
    }

    case 'last_action_was':
      return state.action_log[state.action_log.length - 1]?.action_id === condition.action_id;
    case 'last_companion_was': {
      const last = state.action_log[state.action_log.length - 1];
      return last?.companion_character_ids?.includes(condition.character_id) ?? false;
    }

    case 'protagonist_is':
      return state.active_protagonist_id === condition.protagonist_id;

    case 'protagonist_gender_is': {
      const ch = content.characters.get(state.active_protagonist_id);
      return ch?.gender === condition.gender;
    }
    case 'protagonist_age_in_range': {
      const ch = content.characters.get(state.active_protagonist_id);
      const age = ch?.age;
      if (age === undefined) return false;
      if (condition.min !== undefined && age < condition.min) return false;
      if (condition.max !== undefined && age > condition.max) return false;
      return true;
    }

    case 'flag_set':
      return state.flags[condition.flag] === true;
    case 'flag_not_set':
      return state.flags[condition.flag] !== true;

    case 'event_seen_this_run':
      return (state.event_occurrence_counts[condition.event_id] ?? 0) > 0;
    case 'event_seen_ever':
      return progress.events_seen_ever.includes(condition.event_id);

    case 'achievement_unlocked':
      return progress.unlocked_achievements.includes(condition.achievement_id);

    case 'runs_completed_in_range':
      return inRange(progress.run_history.length, condition.min, condition.max);

    case 'item_in_loadout':
      return state.loadout_item_ids.includes(condition.item_id);
    case 'item_in_inventory':
      return state.in_run_inventory.some((e) => e.item_id === condition.item_id);

    case 'custom': {
      const handler = ctx.customPredicates?.[condition.predicate_id];
      if (!handler) {
        throw new Error(`Custom predicate not registered: ${condition.predicate_id}`);
      }
      return handler(state, progress, condition.args);
    }
  }
}
