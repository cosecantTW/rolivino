/**
 * EffectApplier — pure mutation dispatcher for the 19 Effect kinds.
 * Returns new (RunState, PlayerProgress) without mutating inputs.
 */

import type { ContentLibrary } from '../types/content';
import type { Effect } from '../types/effect';
import type { PlayerProgress } from '../types/progress';
import type { InventoryEntry, RunState } from '../types/runstate';
import type { Universe } from '../types/universe';
import { applyPersonalityImpact } from './personality';
import { clampResource, effectiveMax } from './resource';

export type CustomEffectHandler = (
  state: RunState,
  progress: PlayerProgress,
  args: Record<string, unknown> | undefined,
) => { state: RunState; progress: PlayerProgress };

export interface EffectContext {
  universe: Universe;
  content: ContentLibrary;
  customEffects?: Record<string, CustomEffectHandler>;
}

export interface ApplyResult {
  state: RunState;
  progress: PlayerProgress;
}

/** Clamp a stat value to [-100, +100]. Used for relationship and reputation. */
function clampStat(value: number): number {
  if (value < -100) return -100;
  if (value > 100) return 100;
  return value;
}

/** Clamp a skill to [0, max] using universe.skill_types[skill_id].max (default 100). */
function clampSkill(skillId: string, value: number, universe: Universe): number {
  const def = universe.skill_types.find((s) => s.id === skillId);
  const max = def?.max ?? 100;
  if (value < 0) return 0;
  if (value > max) return max;
  return value;
}

/** Add or replace an inventory entry. Unique items reject duplicates by returning unchanged inventory. */
function grantItem(
  inventory: InventoryEntry[],
  itemId: string,
  isUnique: boolean,
): InventoryEntry[] {
  const existingIdx = inventory.findIndex((e) => e.item_id === itemId);
  if (existingIdx >= 0) {
    if (isUnique) return inventory;
    return inventory.map((e, i) => (i === existingIdx ? { ...e, quantity: e.quantity + 1 } : e));
  }
  return [...inventory, { item_id: itemId, quantity: 1 }];
}

/** Decrement quantity; remove entry when it hits zero. */
function consumeItem(inventory: InventoryEntry[], itemId: string): InventoryEntry[] {
  const idx = inventory.findIndex((e) => e.item_id === itemId);
  if (idx < 0) return inventory;
  const entry = inventory[idx];
  if (!entry) return inventory;
  if (entry.quantity <= 1) return inventory.filter((_, i) => i !== idx);
  return inventory.map((e, i) => (i === idx ? { ...e, quantity: e.quantity - 1 } : e));
}

/** Apply a single Effect. Pure: returns new state/progress, never mutates inputs. */
export function applyEffect(
  state: RunState,
  progress: PlayerProgress,
  effect: Effect,
  ctx: EffectContext,
): ApplyResult {
  const { universe, content } = ctx;

  switch (effect.kind) {
    case 'resource_add': {
      const current = state.resources[effect.resource_id] ?? 0;
      const next = clampResource(
        effect.resource_id,
        current + effect.amount,
        state,
        universe,
        content,
        progress,
      );
      return {
        state: { ...state, resources: { ...state.resources, [effect.resource_id]: next } },
        progress,
      };
    }
    case 'resource_set': {
      const next = clampResource(
        effect.resource_id,
        effect.value,
        state,
        universe,
        content,
        progress,
      );
      return {
        state: { ...state, resources: { ...state.resources, [effect.resource_id]: next } },
        progress,
      };
    }
    case 'resource_max_modifier':
    case 'resource_per_turn_modifier': {
      const expires = effect.duration === 'this_turn' ? state.current_turn : undefined;
      const modKind: 'max' | 'per_turn' =
        effect.kind === 'resource_max_modifier' ? 'max' : 'per_turn';
      return {
        state: {
          ...state,
          resource_modifiers: [
            ...state.resource_modifiers,
            {
              resource_id: effect.resource_id,
              kind: modKind,
              delta: effect.delta,
              expires_at_turn_end: expires,
            },
          ],
        },
        progress,
      };
    }

    case 'personality_impact': {
      const next = applyPersonalityImpact(
        state.personality_vector,
        effect.axis_id,
        effect.amount,
        universe,
      );
      return { state: { ...state, personality_vector: next }, progress };
    }

    case 'skill_add': {
      const current = state.skills[effect.skill_id] ?? 0;
      const next = clampSkill(effect.skill_id, current + effect.amount, universe);
      return {
        state: { ...state, skills: { ...state.skills, [effect.skill_id]: next } },
        progress,
      };
    }
    case 'skill_set': {
      const next = clampSkill(effect.skill_id, effect.value, universe);
      return {
        state: { ...state, skills: { ...state.skills, [effect.skill_id]: next } },
        progress,
      };
    }

    case 'reputation_add': {
      const current = state.reputations[effect.circle_id] ?? 0;
      const next = clampStat(current + effect.amount);
      return {
        state: { ...state, reputations: { ...state.reputations, [effect.circle_id]: next } },
        progress,
      };
    }
    case 'reputation_set': {
      return {
        state: {
          ...state,
          reputations: { ...state.reputations, [effect.circle_id]: clampStat(effect.value) },
        },
        progress,
      };
    }

    case 'relationship_add': {
      const current = state.relationships[effect.character_id] ?? 0;
      const next = clampStat(current + effect.amount);
      return {
        state: {
          ...state,
          relationships: { ...state.relationships, [effect.character_id]: next },
        },
        progress,
      };
    }
    case 'relationship_set': {
      return {
        state: {
          ...state,
          relationships: {
            ...state.relationships,
            [effect.character_id]: clampStat(effect.value),
          },
        },
        progress,
      };
    }

    case 'relationship_add_companions': {
      const ids = state.current_action_companion_ids ?? [];
      if (ids.length === 0) return { state, progress };
      const updated: Record<string, number> = { ...state.relationships };
      for (const id of ids) {
        updated[id] = clampStat((updated[id] ?? 0) + effect.amount);
      }
      return { state: { ...state, relationships: updated }, progress };
    }
    case 'relationship_set_companions': {
      const ids = state.current_action_companion_ids ?? [];
      if (ids.length === 0) return { state, progress };
      const updated: Record<string, number> = { ...state.relationships };
      for (const id of ids) {
        updated[id] = clampStat(effect.value);
      }
      return { state: { ...state, relationships: updated }, progress };
    }

    case 'flag_set':
      return { state: { ...state, flags: { ...state.flags, [effect.flag]: true } }, progress };
    case 'flag_clear': {
      const { [effect.flag]: _removed, ...rest } = state.flags;
      return { state: { ...state, flags: rest }, progress };
    }

    case 'item_grant': {
      const item = content.items.get(effect.item_id);
      const isUnique = item?.unique ?? false;
      return {
        state: {
          ...state,
          in_run_inventory: grantItem(state.in_run_inventory, effect.item_id, isUnique),
        },
        progress,
      };
    }
    case 'item_consume':
      return {
        state: { ...state, in_run_inventory: consumeItem(state.in_run_inventory, effect.item_id) },
        progress,
      };

    case 'queue_event':
      return {
        state: { ...state, pending_event_queue: [...state.pending_event_queue, effect.event_id] },
        progress,
      };

    case 'unlock_item': {
      if (progress.unlocked_item_library.includes(effect.item_id)) {
        return { state, progress };
      }
      return {
        state,
        progress: {
          ...progress,
          unlocked_item_library: [...progress.unlocked_item_library, effect.item_id],
        },
      };
    }

    case 'custom': {
      const handler = ctx.customEffects?.[effect.effect_id];
      if (!handler) {
        throw new Error(`Custom effect not registered: ${effect.effect_id}`);
      }
      return handler(state, progress, effect.args);
    }
  }
}

/** Apply a sequence of effects in array order (reducer fold). */
export function applyEffects(
  state: RunState,
  progress: PlayerProgress,
  effects: Effect[],
  ctx: EffectContext,
): ApplyResult {
  let s = state;
  let p = progress;
  for (const eff of effects) {
    const r = applyEffect(s, p, eff, ctx);
    s = r.state;
    p = r.progress;
  }
  return { state: s, progress: p };
}

/** Re-export effectiveMax for callers that need to recompute caps after modifier mutations. */
export { effectiveMax };
