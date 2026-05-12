import { useState } from 'react';
import type { Character } from '../../../types/character';
import { useI18n } from '../../i18n';
import { Portrait } from '../Portrait';

interface Props {
  universeId: string;
  protagonists: Character[];
  defaultId?: string;
  onConfirm: (protagonistId: string) => void;
  onCancel: () => void;
}

export function SelectProtagonist({
  universeId,
  protagonists,
  defaultId,
  onConfirm,
  onCancel,
}: Props) {
  const { t, loc } = useI18n();
  const [selected, setSelected] = useState<string | undefined>(defaultId ?? protagonists[0]?.id);
  return (
    <div className="rl-step">
      <div className="rl-step__header">
        <div className="rl-step__breadcrumb">{t('prerun.breadcrumb.protagonist')}</div>
        <h2 className="rl-step__title">{t('prerun.protagonist.title')}</h2>
      </div>
      <div className="rl-grid">
        {protagonists.map((p) => (
          <button
            key={p.id}
            type="button"
            className="rl-selectable"
            data-selected={p.id === selected ? 'true' : 'false'}
            onClick={() => setSelected(p.id)}
          >
            <div className="rl-protagonist-row">
              <Portrait
                universeId={universeId}
                imagePath={p.portraits.neutral}
                fallbackLabel={loc(p.display_name)}
                alt={loc(p.portrait_alts?.neutral, loc(p.display_name))}
              />
              <div>
                <div className="rl-selectable__title">{loc(p.display_name)}</div>
                <div className="rl-selectable__desc">{loc(p.short_description)}</div>
              </div>
            </div>
          </button>
        ))}
      </div>
      <div className="rl-step__footer">
        <button type="button" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <span className="rl-step__hint">{t('prerun.protagonist.hint')}</span>
        <button type="button" disabled={!selected} onClick={() => selected && onConfirm(selected)}>
          {t('common.continue')}
        </button>
      </div>
    </div>
  );
}
