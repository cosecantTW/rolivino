/**
 * Bottom-left resource panel — protagonist portrait + per-resource bars.
 * Bars use universe.resource_types.max when defined; bounded resources show fill +
 * value/max, unbounded ones show value only.
 */

import { effectiveMax } from '../../../engine/resource';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
}

export function ResourcePanel({ bundle, run, progress }: Props) {
  const { loc } = useI18n();
  const protagonist = bundle.content.characters.get(run.active_protagonist_id);
  const portraitPath = protagonist?.portraits.neutral;
  const portraitUrl = portraitPath
    ? `/content/${encodeURIComponent(bundle.manifest.id)}/${portraitPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : undefined;
  const portraitInitial = (loc(protagonist?.display_name).trim()[0] ?? '?').toUpperCase();

  return (
    <div className="rl-resource-panel rl-overlay">
      <div
        className="rl-resource-panel__portrait"
        role="img"
        aria-label={loc(protagonist?.display_name, run.active_protagonist_id)}
      >
        {portraitUrl ? (
          <img
            src={portraitUrl}
            alt=""
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
              const sib = e.currentTarget.nextElementSibling as HTMLElement | null;
              if (sib) sib.style.display = 'block';
            }}
          />
        ) : null}
        <span style={{ display: portraitUrl ? 'none' : 'block' }}>{portraitInitial}</span>
      </div>
      <div className="rl-resource-panel__bars">
        {bundle.universe.resource_types.map((r) => {
          const current = run.resources[r.id] ?? 0;
          const cap = effectiveMax(r.id, run, bundle.universe, bundle.content, progress);
          const hasMax = Number.isFinite(cap) && cap > 0;
          const pct = hasMax ? Math.max(0, Math.min(100, (current / cap) * 100)) : 0;
          return (
            <div key={r.id} className="rl-resource-bar">
              <span className="rl-resource-bar__label">{loc(r.label)}</span>
              <span className="rl-resource-bar__track" aria-hidden={!hasMax}>
                {hasMax && (
                  <span
                    className="rl-resource-bar__fill"
                    style={{ ['--fill' as keyof object]: `${pct}%` } as React.CSSProperties}
                  />
                )}
              </span>
              <span className="rl-resource-bar__value">
                {current}
                {hasMax ? ` / ${cap}` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
