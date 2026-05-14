/**
 * TravelList — mobile fallback for connection hotspots. Renders reachable
 * locations as a vertical list so even when the background crops out exit
 * hotspots, the player still has a clear way to move.
 *
 * Close button lives at the bottom (thumb-reach friendly on touch); Escape
 * also closes.
 */

import { useEffect } from 'react';
import { evaluateCondition } from '../../../engine/condition';
import type { Location } from '../../../types/location';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  currentLocation: Location;
  onMove: (toLocationId: string) => void;
  onClose: () => void;
}

export function TravelList({ bundle, run, progress, currentLocation, onMove, onClose }: Props) {
  const { t, loc } = useI18n();
  const ctx = { state: run, progress, universe: bundle.universe, content: bundle.content };
  const reachable = (currentLocation.connections ?? [])
    .map((conn) => {
      const target = bundle.content.locations.get(conn.to_location_id);
      if (!target) return null;
      if (target.discoverability && !evaluateCondition(target.discoverability, ctx)) return null;
      return { conn, target };
    })
    .filter(
      (
        x,
      ): x is { conn: NonNullable<typeof currentLocation.connections>[number]; target: Location } =>
        x !== null,
    );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="rl-travel"
      role="dialog"
      aria-modal="true"
      aria-label={t('in_run.travel.title')}
    >
      <div className="rl-travel__header">
        <span className="rl-travel__title">{t('in_run.travel.title')}</span>
      </div>
      <div className="rl-travel__list">
        {reachable.length === 0 && (
          <div className="rl-travel__item-meta" style={{ padding: 12 }}>
            {t('in_run.travel.empty')}
          </div>
        )}
        {reachable.map(({ conn, target }) => (
          <button
            key={conn.to_location_id}
            type="button"
            className="rl-travel__item"
            onClick={() => onMove(conn.to_location_id)}
          >
            <span className="rl-travel__item-title">{loc(target.name)}</span>
            <span className="rl-travel__item-meta">
              {loc(conn.label, '')}
              {conn.label ? ' · ' : ''}
              {loc(target.description, '')}
            </span>
          </button>
        ))}
      </div>
      <div className="rl-travel__footer">
        <button type="button" className="rl-travel__close" onClick={onClose}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
