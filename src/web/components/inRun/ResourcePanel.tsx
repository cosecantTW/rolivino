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

const RESOURCE_COLORS: Record<string, string> = {
  hp: '#ef4444',
  health: '#ef4444',
  life: '#ef4444',
  stamina: '#22c55e',
  energy: '#22c55e',
  mana: '#3b82f6',
  mp: '#3b82f6',
  time: '#f59e0b',
  coin: '#eab308',
  coins: '#eab308',
  money: '#eab308',
  gold: '#eab308',
};

function colorForResource(id: string): string {
  const normalized = id.toLowerCase();
  return RESOURCE_COLORS[normalized] ?? '#a78bfa';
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
          // Universe-declared max drives whether the bar renders at all. effectiveMax
          // is consulted only when a base max exists, so passive items can bump the cap.
          const hasMax = r.max !== undefined;
          const cap = hasMax
            ? effectiveMax(r.id, run, bundle.universe, bundle.content, progress)
            : 0;
          const pct = hasMax && cap > 0 ? Math.max(0, Math.min(100, (current / cap) * 100)) : 0;
          const value = hasMax ? `${current} / ${cap}` : `${current}`;
          return (
            <div
              key={r.id}
              className="rl-resource-bar"
              data-resource={r.id}
              style={{ ['--resource-color' as keyof object]: colorForResource(r.id) }}
            >
              <span className="rl-resource-bar__label">{loc(r.label)}</span>
              {hasMax ? (
                <span className="rl-resource-bar__track">
                  <span
                    className="rl-resource-bar__fill"
                    style={{ ['--fill' as keyof object]: `${pct}%` } as React.CSSProperties}
                  />
                  <span className="rl-resource-bar__value">{value}</span>
                </span>
              ) : (
                <span className="rl-resource-bar__track rl-resource-bar__track--unbounded">
                  <span className="rl-resource-bar__value">{value}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
