import { evaluateCondition } from '../../../engine/condition';
import type { Action } from '../../../types/action';
import type { Location } from '../../../types/location';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  location: Location;
  onPick: (action: Action) => void;
  onClose: () => void;
}

interface AvailabilityInfo {
  available: boolean;
  /** Localized reason when unavailable; undefined when available. */
  reason?: string;
}

function checkAvailability(
  action: Action,
  bundle: UniverseBundle,
  run: RunState,
  progress: PlayerProgress,
  loc: (
    s: import('../../../types/universe').LocalizedString | undefined,
    fallback?: string,
  ) => string,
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
      return {
        available: false,
        reason: t('in_run.action.max_per_turn'),
      };
    }
  }
  return { available: true };
}

export function ActionMenu({ bundle, run, progress, location, onPick, onClose }: Props) {
  const { t, loc } = useI18n();
  const actions = location.available_action_ids
    .map((id) => bundle.content.actions.get(id))
    .filter((a): a is Action => a !== undefined);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop is a decorative close affordance; the close button + Escape provide accessible alternatives.
    <div
      className="rl-modal-backdrop"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className="rl-modal"
        role="dialog"
        aria-modal="true"
        aria-label={loc(location.name)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="rl-modal__title">{loc(location.name)}</div>
        <div className="rl-action-list">
          {actions.length === 0 && (
            <div className="rl-action-list__desc">{t('in_run.action.empty')}</div>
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
                    return `-${amt} ${label}`;
                  })
                  .join(' · ')
              : '';
            return (
              <button
                key={a.id}
                type="button"
                className="rl-selectable rl-action-list__item"
                disabled={!info.available}
                onClick={() => onPick(a)}
              >
                <div className="rl-action-list__title">{loc(a.label)}</div>
                {(a.effect_hint || a.description) && (
                  <div className="rl-action-list__desc">{loc(a.effect_hint ?? a.description)}</div>
                )}
                {costs && <div className="rl-action-list__costs">{costs}</div>}
                {!info.available && info.reason && (
                  <div className="rl-action-list__desc">{info.reason}</div>
                )}
              </button>
            );
          })}
        </div>
        <div className="rl-modal__footer">
          <button type="button" onClick={onClose}>
            {t('menu.back')}
          </button>
        </div>
      </div>
    </div>
  );
}
