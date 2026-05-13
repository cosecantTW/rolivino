/**
 * MobileInRunLayout — portrait-first in-run UI.
 *
 * Stacked layout:
 *   [ TopBar    ]   day · phase · location  ☰ ⊕(travel)
 *   [ Scene     ]   background + hotspots + portrait + dialog overlay
 *   [ Sheet     ]   collapsed: location name + chevron + end-turn
 *                   expanded: action list + resource bars + end-turn
 *
 * Modals (CompanionPicker, TravelList) overlay this entire stack.
 *
 * Hotspots are still rendered on the background for discoverability hints but the
 * TravelList sheet is the primary nav so cropped backgrounds don't strand the
 * player. ResourcePanel + ActionPanel content is inlined here instead of reused
 * verbatim so we can lay it out vertically inside the sheet.
 */

import { useState } from 'react';
import { getCurrentPhaseId } from '../../../engine/phase';
import { effectiveMax } from '../../../engine/resource';
import type { Action } from '../../../types/action';
import type { Intent, ReducerResult, SessionState } from '../../../types/intent';
import type { PlayerProgress } from '../../../types/progress';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';
import { checkActionAvailability, formatActionCosts } from './actionAvailability';
import { LocationView } from './LocationView';
import { TravelList } from './TravelList';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'in_run' }>;
  progress: PlayerProgress;
  dispatch: (intent: Intent) => ReducerResult;
  onAbandon: () => void;
  onAction: (action: Action) => void;
  onEndTurn: () => void;
  onMove: (toLocationId: string) => void;
  dialogActive: boolean;
  children: React.ReactNode;
}

export function MobileInRunLayout({
  bundle,
  session,
  progress,
  onAbandon,
  onAction,
  onEndTurn,
  onMove,
  dialogActive,
  children,
}: Props) {
  const { t, loc } = useI18n();
  const run = session.run;
  const currentLocation = bundle.content.locations.get(run.current_location_id);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const phaseId = getCurrentPhaseId(run.current_turn, bundle.universe);
  const phaseName =
    bundle.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    bundle.universe.turn.default_phase.name;
  const unit = loc(bundle.universe.turn.unit_label, '');

  const actions = currentLocation
    ? currentLocation.available_action_ids
        .map((id) => bundle.content.actions.get(id))
        .filter((a): a is Action => a !== undefined)
    : [];

  const reachableCount = (currentLocation?.connections ?? []).length;
  const canEndTurn = !dialogActive;

  return (
    <div className="rl-mobile-stage">
      {/* Top bar */}
      <div className="rl-mobile-topbar">
        <div className="rl-mobile-topbar__info">
          <div className="rl-mobile-topbar__primary">
            {t('in_run.day_indicator', { n: run.current_turn, unit })}
          </div>
          <div className="rl-mobile-topbar__secondary">
            {loc(phaseName)} · {loc(currentLocation?.name, run.current_location_id)}
          </div>
        </div>
        <button
          type="button"
          className="rl-mobile-topbar__btn"
          onClick={() => setTravelOpen(true)}
          disabled={dialogActive || reachableCount === 0}
          aria-label={t('in_run.travel.title')}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 1.5C5.5 1.5 3 4 3 7c0 3.8 6 9.5 6 9.5s6-5.7 6-9.5c0-3-2.5-5.5-6-5.5z" />
            <circle cx="9" cy="7" r="2" />
          </svg>
        </button>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="rl-mobile-topbar__btn"
            aria-label={t('in_run.menu.aria')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <line x1="3" y1="5" x2="15" y2="5" />
              <line x1="3" y1="9" x2="15" y2="9" />
              <line x1="3" y1="13" x2="15" y2="13" />
            </svg>
          </button>
          {menuOpen && (
            <div
              className="rl-menu-top-right__dropdown rl-overlay"
              role="menu"
              style={{ top: 48, right: 0 }}
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                role="menuitem"
                className="rl-menu-top-right__item"
                onClick={() => {
                  setMenuOpen(false);
                  onAbandon();
                }}
              >
                {t('in_run.menu.abandon')}
              </button>
              <button type="button" role="menuitem" className="rl-menu-top-right__item" disabled>
                {t('in_run.menu.save_and_exit')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Scene */}
      <div className="rl-mobile-scene">
        {children /* background + hotspots + portrait + dialog */}
      </div>

      {/* Bottom sheet */}
      <div className="rl-sheet" data-expanded={sheetExpanded ? 'true' : 'false'}>
        <button
          type="button"
          className="rl-sheet__handle"
          aria-expanded={sheetExpanded}
          aria-controls="rl-sheet-body"
          onClick={() => setSheetExpanded((v) => !v)}
        >
          <span className="rl-sheet__handle-grip" aria-hidden="true" />
          <span className="rl-sheet__handle-title">{loc(currentLocation?.name, '')}</span>
          <svg
            className="rl-sheet__handle-chevron"
            width="14"
            height="14"
            viewBox="0 0 14 14"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="3,9 7,5 11,9" />
          </svg>
        </button>

        {sheetExpanded && (
          <div className="rl-sheet__body" id="rl-sheet-body">
            <div className="rl-sheet__section-title">{t('in_run.action.header')}</div>
            <div className="rl-sheet__action-list">
              {actions.length === 0 && (
                <div className="rl-action-panel__action-reason">{t('in_run.action.empty')}</div>
              )}
              {actions.map((a) => {
                const info = checkActionAvailability(a, bundle, run, progress, loc, t);
                const costs = formatActionCosts(a, bundle, loc);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className="rl-action-panel__action"
                    disabled={!info.available || dialogActive}
                    onClick={() => {
                      setSheetExpanded(false);
                      onAction(a);
                    }}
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

            <div className="rl-sheet__section-title">{t('in_run.status.header')}</div>
            <div className="rl-sheet__resources">
              {bundle.universe.resource_types.map((r) => {
                const current = run.resources[r.id] ?? 0;
                const hasMax = r.max !== undefined;
                const cap = hasMax
                  ? effectiveMax(r.id, run, bundle.universe, bundle.content, progress)
                  : 0;
                const pct =
                  hasMax && cap > 0 ? Math.max(0, Math.min(100, (current / cap) * 100)) : 0;
                return (
                  <div key={r.id} className="rl-resource-bar">
                    <span className="rl-resource-bar__label">{loc(r.label)}</span>
                    {hasMax ? (
                      <span className="rl-resource-bar__track">
                        <span
                          className="rl-resource-bar__fill"
                          style={
                            {
                              ['--fill' as keyof object]: `${pct}%`,
                            } as React.CSSProperties
                          }
                        />
                      </span>
                    ) : (
                      <span aria-hidden="true" />
                    )}
                    <span className="rl-resource-bar__value">
                      {current}
                      {hasMax ? ` / ${cap}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rl-sheet__footer">
          <button
            type="button"
            className="rl-sheet__end-turn"
            disabled={!canEndTurn}
            onClick={onEndTurn}
          >
            {t('in_run.end_turn')}
          </button>
        </div>
      </div>

      {/* Travel sheet overlay */}
      {travelOpen && currentLocation && (
        <TravelList
          bundle={bundle}
          run={run}
          progress={progress}
          currentLocation={currentLocation}
          onMove={(id) => {
            setTravelOpen(false);
            onMove(id);
          }}
          onClose={() => setTravelOpen(false)}
        />
      )}
    </div>
  );
}

/** Renders the connection hotspots inside the mobile scene area. Pulled out so
 *  InRunShell can compose the desktop branch unchanged while mobile delegates
 *  positioning to MobileInRunLayout's children slot. */
export function MobileSceneHotspots({
  bundle,
  session,
  progress,
  onMove,
}: {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'in_run' }>;
  progress: PlayerProgress;
  onMove: (toLocationId: string) => void;
}) {
  const currentLocation = bundle.content.locations.get(session.run.current_location_id);
  if (!currentLocation) return null;
  return (
    <LocationView
      bundle={bundle}
      run={session.run}
      progress={progress}
      location={currentLocation}
      onMove={onMove}
    />
  );
}
