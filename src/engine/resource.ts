/**
 * Resource derivation — effective max / per_turn computed from base + modifiers + passive items.
 * Pure read functions; do not mutate state.
 */

import type { ContentLibrary } from '../types/content';
import type { PlayerProgress } from '../types/progress';
import type { RunState } from '../types/runstate';
import type { Universe } from '../types/universe';
import { type ConditionContext, evaluateCondition } from './condition';

/** Sum a kind of resource modifier from RunState.resource_modifiers + active passive items. */
function sumModifiers(
  resourceId: string,
  kind: 'max' | 'per_turn',
  state: RunState,
  content: ContentLibrary,
  conditionCtx: ConditionContext,
): number {
  let total = 0;

  for (const mod of state.resource_modifiers) {
    if (mod.resource_id === resourceId && mod.kind === kind) total += mod.delta;
  }

  for (const entry of state.in_run_inventory) {
    const item = content.items.get(entry.item_id);
    if (!item || item.activation.kind !== 'passive') continue;
    if (
      item.activation.activation_conditions &&
      !evaluateCondition(item.activation.activation_conditions, conditionCtx)
    ) {
      continue;
    }
    for (const eff of item.activation.effects) {
      const matchedKind = kind === 'max' ? 'resource_max_modifier' : 'resource_per_turn_modifier';
      if (eff.kind === matchedKind && eff.resource_id === resourceId) total += eff.delta;
    }
  }

  return total;
}

/** Effective resource max = base + modifier sum. Returns Infinity when no base max defined. */
export function effectiveMax(
  resourceId: string,
  state: RunState,
  universe: Universe,
  content: ContentLibrary,
  progress: PlayerProgress,
): number {
  const baseDef = universe.resource_types.find((r) => r.id === resourceId);
  const base = baseDef?.max ?? Number.POSITIVE_INFINITY;
  const ctx: ConditionContext = { state, progress, universe, content };
  return base + sumModifiers(resourceId, 'max', state, content, ctx);
}

/** Effective per-turn refill amount = base + modifier sum. Negative values allowed (auto-drain). */
export function effectivePerTurn(
  resourceId: string,
  state: RunState,
  universe: Universe,
  content: ContentLibrary,
  progress: PlayerProgress,
): number {
  const baseDef = universe.resource_types.find((r) => r.id === resourceId);
  const base = baseDef?.per_turn_amount ?? 0;
  const ctx: ConditionContext = { state, progress, universe, content };
  return base + sumModifiers(resourceId, 'per_turn', state, content, ctx);
}

/** Clamp a resource value to [0, effectiveMax]. */
export function clampResource(
  resourceId: string,
  value: number,
  state: RunState,
  universe: Universe,
  content: ContentLibrary,
  progress: PlayerProgress,
): number {
  const max = effectiveMax(resourceId, state, universe, content, progress);
  if (value < 0) return 0;
  if (value > max) return max;
  return value;
}
