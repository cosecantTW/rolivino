/**
 * Top-left HUD plate — compact, no field labels.
 * Layout: 「Day 3/15」 on the first line, 「Finale · Alder Gate Plaza」 on the second.
 */

import { getCurrentPhaseId } from '../../../engine/phase';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
}

export function TopLeftInfo({ bundle, run }: Props) {
  const { loc } = useI18n();
  const phaseId = getCurrentPhaseId(run.current_turn, bundle.universe);
  const phaseName =
    bundle.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    bundle.universe.turn.default_phase.name;
  const unit = loc(bundle.universe.turn.unit_label, '');
  const location = bundle.content.locations.get(run.current_location_id);

  return (
    <div className="rl-info-top-left rl-overlay">
      <div className="rl-info-top-left__primary">
        {unit} {run.current_turn} / {bundle.universe.turn.total_turns}
      </div>
      <div className="rl-info-top-left__secondary">
        <span>{loc(phaseName)}</span>
        <span className="rl-info-top-left__dot" aria-hidden="true" />
        <span>{loc(location?.name, run.current_location_id)}</span>
      </div>
    </div>
  );
}
