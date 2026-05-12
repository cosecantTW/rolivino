/**
 * CompanionPicker — modal shown when an action has prompts_companion=true.
 * Filters out the active protagonist and any character whose availability fails.
 * Single-companion model with optional "alone" option; reducer accepts an
 * empty array. Multi-select UX is a future toggle on the picker itself.
 */

import { useState } from 'react';
import { evaluateCondition } from '../../../engine/condition';
import type { Action } from '../../../types/action';
import type { Character } from '../../../types/character';
import type { PlayerProgress } from '../../../types/progress';
import type { RunState } from '../../../types/runstate';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';
import { Portrait } from '../Portrait';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
  action: Action;
  onConfirm: (companionIds: string[]) => void;
  onCancel: () => void;
}

export function CompanionPicker({ bundle, run, progress, action, onConfirm, onCancel }: Props) {
  const { t, loc } = useI18n();
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);

  const condCtx = { state: run, progress, universe: bundle.universe, content: bundle.content };
  const eligible: Character[] = Array.from(bundle.content.characters.values()).filter((c) => {
    if (c.id === run.active_protagonist_id) return false;
    if (c.availability && !evaluateCondition(c.availability, condCtx)) return false;
    return true;
  });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop is a decorative close affordance; the close button + Escape provide accessible alternatives.
    <div
      className="rl-modal-backdrop"
      onClick={onCancel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div
        className="rl-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('in_run.companion.title')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="rl-modal__title">{t('in_run.companion.title')}</div>
        <p className="rl-action-list__desc" style={{ marginBottom: 12 }}>
          {t('in_run.companion.body', { action: loc(action.label) })}
        </p>
        <div
          className="rl-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
        >
          <button
            key="__alone__"
            type="button"
            className="rl-selectable"
            data-selected={selectedId === undefined ? 'true' : 'false'}
            onClick={() => setSelectedId(undefined)}
          >
            <div className="rl-selectable__title">{t('in_run.companion.alone')}</div>
            <div className="rl-selectable__desc">{t('in_run.companion.alone_desc')}</div>
          </button>
          {eligible.map((c) => (
            <button
              key={c.id}
              type="button"
              className="rl-selectable"
              data-selected={selectedId === c.id ? 'true' : 'false'}
              onClick={() => setSelectedId(c.id)}
            >
              <div className="rl-protagonist-row">
                <Portrait
                  universeId={bundle.manifest.id}
                  imagePath={c.portraits.neutral}
                  fallbackLabel={loc(c.display_name)}
                  alt={loc(c.portrait_alts?.neutral, loc(c.display_name))}
                />
                <div>
                  <div className="rl-selectable__title">{loc(c.display_name)}</div>
                  <div className="rl-selectable__desc">{loc(c.short_description)}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
        <div className="rl-modal__footer">
          <button type="button" onClick={onCancel}>
            {t('menu.back')}
          </button>
          <button
            type="button"
            style={{ marginLeft: 8 }}
            onClick={() => onConfirm(selectedId ? [selectedId] : [])}
          >
            {t('common.continue')}
          </button>
        </div>
      </div>
    </div>
  );
}
