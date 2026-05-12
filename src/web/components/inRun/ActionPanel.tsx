/**
 * Bottom-right action panel — fixed list of the current location's actions plus the
 * end-turn button. Always visible (until a dialog or modal raises). Disabled actions
 * still display with their unavailability reason for player clarity.
 */

import { evaluateCondition } from '../../../engine/condition';
import type { Action } from '../../../types/action';
import type { Location } from '../../../types/location';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { LocalizedString } from '../../../types/universe';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  location: Location;
  canEndTurn: boolean;
  onAction: (action: Action) => void;
  onEndTurn: () => void;
}

interface AvailabilityInfo {
  available: boolean;
  reason?: string;
}

function checkAvailability(
  action: Action,
  bundle: UniverseBundle,
  run: RunState,
  progress: PlayerProgress,
  loc: (s: LocalizedString | undefined, fallback?: string) => string,
  t: (key: string, vars?: Record<string, string | number>) => string,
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

export function ActionPanel({
  bundle,
  run,
  progress,
  location,
  canEndTurn,
  onAction,
  onEndTurn,
}: Props) {
  const { t, loc } = useI18n();
  const actions = location.available_action_ids
    .map((id) => bundle.content.actions.get(id))
    .filter((a): a is Action => a !== undefined);

  return (
    <div className="rl-action-panel rl-overlay">
      <div className="rl-action-panel__header">{loc(location.name)}</div>
      <div className="rl-action-panel__list">
        {actions.length === 0 && (
          <div className="rl-action-panel__action-reason">{t('in_run.action.empty')}</div>
        )}
        {actions.map((a) => {
          const info = checkAvailability(a, bundle, run, progress, loc, t);
          const costs = a.resource_costs
            ? Object.entries(a.resource_costs)
                .map(([rid, amt]) => {
                  const label = loc(
                    bundle.universe.resource_types.find((r) => r.id === rid)?.label,
                    rid,
                  );
                  return `${label} -${amt}`;
                })
                .join(' · ')
            : '';
          return (
            <button
              key={a.id}
              type="button"
              className="rl-action-panel__action"
              disabled={!info.available}
              onClick={() => onAction(a)}
            >
              <span className="rl-action-panel__action-title">{loc(a.label)}</span>
              {(a.effect_hint || a.description) && (
                <span className="rl-action-panel__action-meta">
                  {loc(a.effect_hint ?? a.description)}
                </span>
              )}
              {costs && (
                <span className="rl-action-panel__action-meta">
                  <b>{costs}</b>
                </span>
              )}
              {!info.available && info.reason && (
                <span className="rl-action-panel__action-reason">{info.reason}</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="rl-action-panel__divider" />
      <button
        type="button"
        className="rl-action-panel__end-turn"
        disabled={!canEndTurn}
        onClick={onEndTurn}
      >
        {t('in_run.end_turn')}
      </button>
    </div>
  );
}
