/**
 * ActionRibbon — horizontal scrollable list of current-location actions.
 *
 * Interaction model:
 *   - Tap (touch) or click (mouse) → executes the action immediately.
 *   - Hover (mouse) or long-press (touch, ~280ms) → reveals a floating
 *     description popover ABOVE the card. Pointer release / leave dismisses
 *     it, and during a long-press the subsequent click is suppressed so a
 *     "show me the description" gesture never accidentally fires the action.
 */

import { useCallback, useRef, useState } from 'react';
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

const LONG_PRESS_MS = 280;

export function ActionRibbon({ bundle, run, progress, location, disabled, onExecute }: Props) {
  const { t, loc } = useI18n();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  const actions = location.available_action_ids
    .map((id) => bundle.content.actions.get(id))
    .filter((a): a is Action => a !== undefined);

  const showPreview = useCallback((id: string) => setPreviewId(id), []);
  const hidePreview = useCallback(() => setPreviewId(null), []);

  function handlePointerDown(id: string) {
    longPressFired.current = false;
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      showPreview(id);
    }, LONG_PRESS_MS);
  }

  function clearTimer() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function handlePointerUp() {
    clearTimer();
    // Keep the preview visible only while the press is held; release dismisses.
    if (longPressFired.current) hidePreview();
  }

  function handlePointerCancel() {
    clearTimer();
    longPressFired.current = false;
    hidePreview();
  }

  return (
    <div className="rl-ribbon-row">
      <div className="rl-ribbon">
        {actions.length === 0 && <div className="rl-ribbon__empty">{t('in_run.action.empty')}</div>}
        {actions.map((a) => {
          const info = checkActionAvailability(a, bundle, run, progress, loc, t);
          const costs = formatActionCosts(a, bundle, loc);
          const isDisabled = !info.available || disabled;
          return (
            <div key={a.id} className="rl-ribbon__cell">
              {previewId === a.id && (
                <div className="rl-ribbon__popover" role="tooltip">
                  <div className="rl-ribbon__popover-title">{loc(a.label)}</div>
                  {(a.effect_hint || a.description) && (
                    <div className="rl-ribbon__popover-desc">
                      {loc(a.effect_hint ?? a.description)}
                    </div>
                  )}
                  {costs && <div className="rl-ribbon__popover-cost">{costs}</div>}
                  {!info.available && info.reason && (
                    <div className="rl-ribbon__popover-reason">{info.reason}</div>
                  )}
                </div>
              )}
              <button
                type="button"
                className="rl-ribbon__card"
                data-disabled={isDisabled ? 'true' : 'false'}
                disabled={isDisabled}
                onMouseEnter={() => showPreview(a.id)}
                onMouseLeave={() => {
                  hidePreview();
                  longPressFired.current = false;
                }}
                onFocus={() => showPreview(a.id)}
                onBlur={hidePreview}
                onPointerDown={(e) => {
                  if (e.pointerType === 'touch') handlePointerDown(a.id);
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === 'touch') handlePointerUp();
                }}
                onPointerCancel={handlePointerCancel}
                onPointerLeave={handlePointerCancel}
                onClick={() => {
                  if (longPressFired.current) {
                    // Long-press already showed the preview — suppress accidental fire.
                    longPressFired.current = false;
                    return;
                  }
                  hidePreview();
                  onExecute(a);
                }}
              >
                <span className="rl-ribbon__title">{loc(a.label)}</span>
                {costs && <span className="rl-ribbon__cost">{costs}</span>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
