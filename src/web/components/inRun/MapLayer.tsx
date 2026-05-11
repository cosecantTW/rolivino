import { evaluateCondition } from '../../../engine/condition';
import { useI18n } from '../../i18n';
import type { UniverseBundle } from '../../api';
import type { Location } from '../../../types/location';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  onSelect: (location: Location) => void;
}

export function MapLayer({ bundle, run, progress, onSelect }: Props) {
  const { loc } = useI18n();
  const ctx = {
    state: run,
    progress,
    universe: bundle.universe,
    content: bundle.content,
  };
  const visible = Array.from(bundle.content.locations.values()).filter((l) => {
    if (!l.discoverability) return true;
    return evaluateCondition(l.discoverability, ctx);
  });

  return (
    <div className="rl-map">
      {visible.map((l) => (
        <button
          key={l.id}
          type="button"
          className="rl-map__node"
          data-current={l.id === run.current_location_id ? 'true' : 'false'}
          style={{ left: `${l.position.x * 100}%`, top: `${l.position.y * 100}%` }}
          onClick={() => onSelect(l)}
        >
          {loc(l.name)}
        </button>
      ))}
    </div>
  );
}
