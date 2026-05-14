/**
 * ActionRibbon — horizontal scrollable list of current-location actions.
 *
 * Interaction model:
 *   - Tap (touch) or click (mouse) → executes the action immediately.
 *   - Hover (mouse) or long-press (touch, ~280ms) → reveals a floating
 *     description popover ABOVE the card. Pointer release / leave dismisses
 *     it, and during a long-press the subsequent click is suppressed so a
 *     "show me the description" gesture never accidentally fires the action.
 *
 * The popover uses position: fixed anchored to the card's bounding rect so
 * it escapes the .rl-ribbon overflow-x:auto container (which silently clips
 * overflow-y when one axis is non-visible).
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

interface PreviewState {
  action: Action;
  rect: { left: number; top: number; width: number };
}

export function ActionRibbon({ bundle, run, progress, location, disabled, onExecute }: Props) {
  const { t, loc } = useI18n();
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  const actions = location.available_action_ids
    .map((id) => bundle.content.actions.get(id))
    .filter((a): a is Action => a !== undefined);

  const showPreview = useCallback((action: Action, target: HTMLElement) => {
    const r = target.getBoundingClientRect();
    setPreview({ action, rect: { left: r.left, top: r.top, width: r.width } });
  }, []);

  const hidePreview = useCallback(() => setPreview(null), []);

  function startLongPress(action: Action, target: HTMLElement) {
    longPressFired.current = false;
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      showPreview(action, target);
    }, LONG_PRESS_MS);
  }

  function clearTimer() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  const previewInfo = preview
    ? (() => {
        const info = checkActionAvailability(preview.action, bundle, run, progress, loc, t);
        const costs = formatActionCosts(preview.action, bundle, loc);
        return { info, costs };
      })()
    : null;

  return (
    <div className="rl-ribbon-row">
      <div className="rl-ribbon">
        {actions.length === 0 && <div className="rl-ribbon__empty">{t('in_run.action.empty')}</div>}
        {actions.map((a) => {
          const info = checkActionAvailability(a, bundle, run, progress, loc, t);
          const costs = formatActionCosts(a, bundle, loc);
          const isDisabled = !info.available || disabled;
          return (
            <button
              key={a.id}
              type="button"
              className="rl-ribbon__card"
              data-disabled={isDisabled ? 'true' : 'false'}
              disabled={isDisabled}
              onMouseEnter={(e) => showPreview(a, e.currentTarget)}
              onMouseLeave={() => {
                hidePreview();
                longPressFired.current = false;
              }}
              onFocus={(e) => showPreview(a, e.currentTarget)}
              onBlur={hidePreview}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') startLongPress(a, e.currentTarget);
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') {
                  clearTimer();
                  if (longPressFired.current) hidePreview();
                }
              }}
              onPointerCancel={() => {
                clearTimer();
                longPressFired.current = false;
                hidePreview();
              }}
              onClick={() => {
                if (longPressFired.current) {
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
          );
        })}
      </div>

      {preview && previewInfo && (
        <div
          className="rl-ribbon__popover"
          role="tooltip"
          style={{
            position: 'fixed',
            left: preview.rect.left,
            top: preview.rect.top - 12,
            transform: 'translateY(-100%)',
            minWidth: Math.max(220, preview.rect.width),
            maxWidth: 320,
          }}
        >
          <div className="rl-ribbon__popover-title">{loc(preview.action.label)}</div>
          {(preview.action.effect_hint || preview.action.description) && (
            <div className="rl-ribbon__popover-desc">
              {loc(preview.action.effect_hint ?? preview.action.description)}
            </div>
          )}
          {previewInfo.costs && <div className="rl-ribbon__popover-cost">{previewInfo.costs}</div>}
          {!previewInfo.info.available && previewInfo.info.reason && (
            <div className="rl-ribbon__popover-reason">{previewInfo.info.reason}</div>
          )}
        </div>
      )}
    </div>
  );
}
