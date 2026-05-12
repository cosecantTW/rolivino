import { getCurrentPhaseId } from '../../../engine/phase';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  canEndTurn: boolean;
  onEndTurn: () => void;
  onMainMenu: () => void;
}

export function Hud({ bundle, run, canEndTurn, onEndTurn, onMainMenu }: Props) {
  const { t, loc } = useI18n();
  const phaseId = getCurrentPhaseId(run.current_turn, bundle.universe);
  const phaseName =
    bundle.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    bundle.universe.turn.default_phase.name;
  const unit = loc(bundle.universe.turn.unit_label, '');
  const location = bundle.content.locations.get(run.current_location_id);

  return (
    <div className="rl-hud">
      <div className="rl-hud__panel">
        <div className="rl-hud__row">
          <span className="rl-hud__key">{unit}</span>
          <span className="rl-hud__val">
            {run.current_turn} / {bundle.universe.turn.total_turns}
          </span>
        </div>
        <div className="rl-hud__row">
          <span className="rl-hud__key">{t('in_run.hud.phase')}</span>
          <span className="rl-hud__val">{loc(phaseName)}</span>
          <span className="rl-hud__key">·</span>
          <span className="rl-hud__val">{loc(location?.name, run.current_location_id)}</span>
        </div>
        <div className="rl-hud__row">
          {bundle.universe.resource_types.map((r) => (
            <span key={r.id} className="rl-hud__val">
              {loc(r.label)} {run.resources[r.id] ?? 0}
            </span>
          ))}
        </div>
      </div>
      <div className="rl-hud__actions">
        <button type="button" onClick={onEndTurn} disabled={!canEndTurn}>
          {t('in_run.end_turn')}
        </button>
        <button type="button" onClick={onMainMenu} style={{ opacity: 0.7 }}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
