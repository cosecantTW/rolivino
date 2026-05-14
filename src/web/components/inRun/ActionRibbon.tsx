/**
 * ActionRibbon — horizontal scrollable list of current-location actions.
 *
 * Tapping a card opens a centered detail sheet that surfaces description /
 * cost / unavailability reason and an explicit "Execute" CTA, so accidental
 * touches on small screens don't fire actions. Mouse hover on the card also
 * highlights the same info inline so the desktop side-effect is intentional.
 */

import { useState } from 'react';
import type { Action } from '../../../types/action';
import type { Location } from '../../../types/location';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';
import { checkActionAvailability, formatActionCosts } from './actionAvailability';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  location: Location;
  disabled: boolean;
  onExecute: (action: Action) => void;
}

export function ActionRibbon({ bundle, run, progress, location, disabled, onExecute }: Props) {
  const { t, loc } = useI18n();
  const [openId, setOpenId] = useState<string | null>(null);

  const actions = location.available_action_ids
    .map((id) => bundle.content.actions.get(id))
    .filter((a): a is Action => a !== undefined);

  const openAction = openId ? actions.find((a) => a.id === openId) : undefined;

  return (
    <>
      <div className="rl-ribbon">
        {actions.length === 0 && <div className="rl-ribbon__empty">{t('in_run.action.empty')}</div>}
        {actions.map((a) => {
          const info = checkActionAvailability(a, bundle, run, progress, loc, t);
          const costs = formatActionCosts(a, bundle, loc);
          return (
            <button
              key={a.id}
              type="button"
              className="rl-ribbon__card"
              data-disabled={!info.available || disabled ? 'true' : 'false'}
              onClick={() => setOpenId(a.id)}
            >
              <span className="rl-ribbon__title">{loc(a.label)}</span>
              {costs && <span className="rl-ribbon__cost">{costs}</span>}
            </button>
          );
        })}
      </div>

      {openAction &&
        (() => {
          const info = checkActionAvailability(openAction, bundle, run, progress, loc, t);
          const costs = formatActionCosts(openAction, bundle, loc);
          const canExecute = info.available && !disabled;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: backdrop is a decorative close affordance; cancel button + Escape provide accessible alternatives.
            <div
              className="rl-modal-backdrop"
              onClick={() => setOpenId(null)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpenId(null);
              }}
            >
              <div
                className="rl-modal"
                role="dialog"
                aria-modal="true"
                aria-label={loc(openAction.label)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                style={{ maxWidth: 420 }}
              >
                <div className="rl-modal__title">{loc(openAction.label)}</div>
                {(openAction.effect_hint || openAction.description) && (
                  <p className="rl-ribbon__detail-desc">
                    {loc(openAction.effect_hint ?? openAction.description)}
                  </p>
                )}
                {costs && (
                  <p className="rl-ribbon__detail-cost">
                    <b>{costs}</b>
                  </p>
                )}
                {!canExecute && info.reason && (
                  <p className="rl-ribbon__detail-reason">{info.reason}</p>
                )}
                <div className="rl-modal__footer">
                  <button type="button" onClick={() => setOpenId(null)}>
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    className="rl-ribbon__detail-go"
                    disabled={!canExecute}
                    onClick={() => {
                      setOpenId(null);
                      onExecute(openAction);
                    }}
                    style={{ marginLeft: 8 }}
                  >
                    {t('in_run.action.execute')}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </>
  );
}
