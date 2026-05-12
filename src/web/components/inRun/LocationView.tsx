/**
 * LocationView — connection hotspots overlaid on the current location's background.
 * Each hotspot's button_position is normalised 0..1 and rendered as an absolutely
 * positioned button with a pulsing dot + label, satisfying req 2-B/2-D/2-E.
 */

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
  location: Location;
  onMove: (toLocationId: string) => void;
}

export function LocationView({ bundle, run, progress, location, onMove }: Props) {
  const { loc } = useI18n();
  const condCtx = { state: run, progress, universe: bundle.universe, content: bundle.content };

  return (
    <div className="rl-hotspots">
      {(location.connections ?? []).map((conn) => {
        const target = bundle.content.locations.get(conn.to_location_id);
        if (!target) return null;
        // Hide hotspots to undiscovered locations.
        if (target.discoverability && !evaluateCondition(target.discoverability, condCtx)) {
          return null;
        }
        const label = loc(conn.label ?? target.name, conn.to_location_id);
        return (
          <button
            key={conn.to_location_id}
            type="button"
            className="rl-hotspot"
            style={{
              left: `${conn.button_position.x * 100}%`,
              top: `${conn.button_position.y * 100}%`,
            }}
            onClick={() => onMove(conn.to_location_id)}
            aria-label={label}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
