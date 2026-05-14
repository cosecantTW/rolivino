/**
 * MobileInRunLayout — portrait-first in-run UI.
 *
 * Stacked layout:
 *   [ TopBar    ]   day · phase · location  📍  ☰
 *   [ Scene     ]   background + hotspots + portrait + dialog overlay
 *   [ BottomBar ]   👤 status • action ribbon (horizontal scroll) • ▶ end-turn
 *
 * Modals overlay everything (StatusModal, TravelList, action-detail, companion
 * picker, end-turn confirm).
 *
 * Portrait sits anchored higher than desktop so the face isn't covered by the
 * dialog box. End-turn here is a compact glyph button; the confirmation flow
 * (when end_turn_conversions apply) is owned by the parent InRunShell.
 */

import { useState } from 'react';
import { getCurrentPhaseId } from '../../../engine/phase';
import type { Action } from '../../../types/action';
import type { Intent, ReducerResult, SessionState } from '../../../types/intent';
import type { PlayerProgress } from '../../../types/progress';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';
import { ActionRibbon } from './ActionRibbon';
import { LocationView } from './LocationView';
import { StatusModal } from './StatusModal';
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
  const [travelOpen, setTravelOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const phaseId = getCurrentPhaseId(run.current_turn, bundle.universe);
  const phaseName =
    bundle.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    bundle.universe.turn.default_phase.name;
  const unit = loc(bundle.universe.turn.unit_label, '');
  const reachableCount = (currentLocation?.connections ?? []).length;

  const portraitChar = bundle.content.characters.get(run.active_protagonist_id);
  const portraitPath = portraitChar?.portraits.neutral;
  const portraitUrl = portraitPath
    ? `/content/${encodeURIComponent(bundle.manifest.id)}/${portraitPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : undefined;
  const portraitInitial = (loc(portraitChar?.display_name).trim()[0] ?? '?').toUpperCase();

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

      {/* Bottom bar */}
      <div className="rl-bottom-bar">
        <button
          type="button"
          className="rl-bottom-bar__status"
          aria-label={t('in_run.status.header')}
          onClick={() => setStatusOpen(true)}
        >
          {portraitUrl ? <img src={portraitUrl} alt="" /> : <span>{portraitInitial}</span>}
        </button>

        <div className="rl-bottom-bar__ribbon">
          {currentLocation && (
            <ActionRibbon
              bundle={bundle}
              run={run}
              progress={progress}
              location={currentLocation}
              disabled={dialogActive}
              onExecute={onAction}
            />
          )}
        </div>

        <button
          type="button"
          className="rl-bottom-bar__end-turn"
          aria-label={t('in_run.end_turn')}
          disabled={dialogActive}
          onClick={onEndTurn}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 22 22"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="6,4 17,11 6,18" />
          </svg>
        </button>
      </div>

      {/* Status modal */}
      {statusOpen && (
        <StatusModal
          bundle={bundle}
          run={run}
          progress={progress}
          onClose={() => setStatusOpen(false)}
        />
      )}

      {/* Travel sheet */}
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

/** Renders connection hotspots inside the mobile scene area. */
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
