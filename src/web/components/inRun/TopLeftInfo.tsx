/**
 * Top-left HUD plate — compact, no field labels.
 * Primary line uses i18n key `in_run.day_indicator` with `{n}` + `{unit}` so each
 * locale chooses the natural phrasing (第 N 日 / N day / N日). The total-turns
 * denominator is intentionally omitted; players track their own deadline.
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
  const { t, loc } = useI18n();
  const phaseId = getCurrentPhaseId(run.current_turn, bundle.universe);
  const phaseName =
    bundle.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    bundle.universe.turn.default_phase.name;
  const unit = loc(bundle.universe.turn.unit_label, '');
  const location = bundle.content.locations.get(run.current_location_id);

  return (
    <div className="rl-info-top-left rl-overlay">
      <div className="rl-info-top-left__primary">
        {t('in_run.day_indicator', { n: run.current_turn, unit })}
      </div>
      <div className="rl-info-top-left__secondary">
        <span>{loc(phaseName)}</span>
        <span className="rl-info-top-left__dot" aria-hidden="true" />
        <span>{loc(location?.name, run.current_location_id)}</span>
      </div>
    </div>
  );
}
