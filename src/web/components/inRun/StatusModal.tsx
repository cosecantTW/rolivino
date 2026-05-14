/**
 * StatusModal — full-screen mobile sheet that surfaces the protagonist portrait,
 * resource bars, and skill summary. Opens via the bottom-bar status button.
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
  onClose: () => void;
}

export function StatusModal({ bundle, run, progress, onClose }: Props) {
  const { t, loc } = useI18n();
  const protagonist = bundle.content.characters.get(run.active_protagonist_id);
  const portraitPath = protagonist?.portraits.neutral;
  const portraitUrl = portraitPath
    ? `/content/${encodeURIComponent(bundle.manifest.id)}/${portraitPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : undefined;

  return (
    <div
      className="rl-travel"
      role="dialog"
      aria-modal="true"
      aria-label={t('in_run.status.header')}
    >
      <div className="rl-travel__header">
        <span className="rl-travel__title">{t('in_run.status.header')}</span>
        <button
          type="button"
          className="rl-mobile-topbar__btn"
          onClick={onClose}
          aria-label={t('menu.back')}
        >
          ✕
        </button>
      </div>
      <div className="rl-status-modal__body">
        <div className="rl-status-modal__portrait">
          {portraitUrl ? (
            <img src={portraitUrl} alt="" />
          ) : (
            <span>{(loc(protagonist?.display_name).trim()[0] ?? '?').toUpperCase()}</span>
          )}
        </div>
        <div className="rl-status-modal__name">
          {loc(protagonist?.display_name, run.active_protagonist_id)}
        </div>

        <div className="rl-status-modal__section-title">{t('in_run.status.resources')}</div>
        <div className="rl-status-modal__resources">
          {bundle.universe.resource_types.map((r) => {
            const current = run.resources[r.id] ?? 0;
            const hasMax = r.max !== undefined;
            const cap = hasMax
              ? effectiveMax(r.id, run, bundle.universe, bundle.content, progress)
              : 0;
            const pct = hasMax && cap > 0 ? Math.max(0, Math.min(100, (current / cap) * 100)) : 0;
            return (
              <div key={r.id} className="rl-resource-bar">
                <span className="rl-resource-bar__label">{loc(r.label)}</span>
                {hasMax ? (
                  <span className="rl-resource-bar__track">
                    <span
                      className="rl-resource-bar__fill"
                      style={{ ['--fill' as keyof object]: `${pct}%` } as React.CSSProperties}
                    />
                  </span>
                ) : (
                  <span aria-hidden="true" />
                )}
                <span className="rl-resource-bar__value">
                  {current}
                  {hasMax ? ` / ${cap}` : ''}
                </span>
              </div>
            );
          })}
        </div>

        {bundle.universe.skill_types.length > 0 && (
          <>
            <div className="rl-status-modal__section-title">{t('in_run.status.skills')}</div>
            <div className="rl-status-modal__skills">
              {bundle.universe.skill_types.map((sk) => (
                <div key={sk.id} className="rl-status-modal__skill">
                  <span>{loc(sk.label)}</span>
                  <span>{run.skills[sk.id] ?? 0}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
