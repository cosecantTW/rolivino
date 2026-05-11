import { useI18n } from '../i18n';
import type { UniverseBundle } from '../api';
import type { SessionState } from '../../types/intent';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'in_run' }>;
  onAbandon: () => void;
}

/**
 * Placeholder until Stage 5 lands the VN shell (background + portrait +
 * dialog box + HUD + map + action sub-menu). For now: confirms the engine
 * transitioned into in_run and renders a minimal HUD snapshot.
 */
export function InRunShell({ bundle, session, onAbandon }: Props) {
  const { t, loc } = useI18n();
  const run = session.run;
  const location = bundle.content.locations.get(run.current_location_id);
  const unit = loc(bundle.universe.turn.unit_label, '');

  return (
    <div className="rl-in-run">
      <h2>
        {unit} {run.current_turn}/{bundle.universe.turn.total_turns}
      </h2>
      <div>
        @ {loc(location?.name, run.current_location_id)}
      </div>
      <div className="rl-in-run__hud">
        {bundle.universe.resource_types.map((r) => (
          <span key={r.id}>
            {loc(r.label)}: {run.resources[r.id] ?? 0}
          </span>
        ))}
      </div>
      <p style={{ marginTop: 24, color: 'var(--rolivino-color-muted)' }}>
        {t('in_run.placeholder')}
      </p>
      <div style={{ marginTop: 18 }}>
        <button type="button" onClick={onAbandon}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
