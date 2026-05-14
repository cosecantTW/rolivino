/**
 * StatusModal — full-screen mobile sheet that surfaces the protagonist portrait,
 * resource bars, and skill summary. Opens via the bottom-bar status button;
 * closes via the explicit ✕, backdrop tap, or Escape key.
 */

import { useEffect } from 'react';
import { effectiveMax } from '../../../engine/resource';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';
import { resourceBarColor } from './resourceColor';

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
      aria-label={t('in_run.status.header')}
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="rl-travel__header">
        <span className="rl-travel__title">{t('in_run.status.header')}</span>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: stopPropagation keeps body taps from closing the modal; bottom Close button + Escape close it. */}
      <div
        className="rl-status-modal__body"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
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
              <div key={r.id} className="rl-status-modal__resource">
                <div className="rl-status-modal__resource-head">
                  <span className="rl-status-modal__resource-label">{loc(r.label)}</span>
                  <span className="rl-status-modal__resource-value">
                    {current}
                    {hasMax ? ` / ${cap}` : ''}
                  </span>
                </div>
                {hasMax && (
                  <div className="rl-status-modal__resource-track">
                    <div
                      className="rl-status-modal__resource-fill"
                      style={{ width: `${pct}%`, background: resourceBarColor(r) }}
                    />
                  </div>
                )}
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
      <div className="rl-travel__footer">
        <button
          type="button"
          className="rl-travel__close"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
