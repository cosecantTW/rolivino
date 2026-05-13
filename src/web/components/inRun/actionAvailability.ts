/**
 * Shared action availability check — reused by both the desktop ActionPanel and the
 * mobile bottom-sheet action list. Returns whether an action can run now plus a
 * localized reason string when it can't.
 */

import { evaluateCondition } from '../../../engine/condition';
import type { Action } from '../../../types/action';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { LocalizedString } from '../../../types/universe';
import type { UniverseBundle } from '../../api';

export interface AvailabilityInfo {
  available: boolean;
  reason?: string;
}

export type LocFn = (s: LocalizedString | undefined, fallback?: string) => string;
export type TFn = (key: string, vars?: Record<string, string | number>) => string;

export function checkActionAvailability(
  action: Action,
  bundle: UniverseBundle,
  run: RunState,
  progress: PlayerProgress,
  loc: LocFn,
  t: TFn,
): AvailabilityInfo {
  if (action.availability) {
    const ctx = { state: run, progress, universe: bundle.universe, content: bundle.content };
    if (!evaluateCondition(action.availability, ctx)) {
      return {
        available: false,
        reason: loc(action.unavailable_hint, t('in_run.action.unavailable')),
      };
    }
  }
  if (action.resource_costs) {
    for (const [resId, cost] of Object.entries(action.resource_costs)) {
      const have = run.resources[resId] ?? 0;
      if (have < cost) {
        const resLabel = loc(
          bundle.universe.resource_types.find((r) => r.id === resId)?.label,
          resId,
        );
        return {
          available: false,
          reason: t('in_run.action.insufficient', { resource: resLabel, need: cost, have }),
        };
      }
    }
  }
  if (action.max_per_turn !== undefined) {
    const used = run.action_log.filter(
      (e) => e.turn === run.current_turn && e.action_id === action.id,
    ).length;
    if (used >= action.max_per_turn) {
      return { available: false, reason: t('in_run.action.max_per_turn') };
    }
  }
  return { available: true };
}

export function formatActionCosts(action: Action, bundle: UniverseBundle, loc: LocFn): string {
  if (!action.resource_costs) return '';
  return Object.entries(action.resource_costs)
    .map(([rid, amt]) => {
      const label = loc(bundle.universe.resource_types.find((r) => r.id === rid)?.label, rid);
      return `${label} -${amt}`;
    })
    .join(' · ');
}
