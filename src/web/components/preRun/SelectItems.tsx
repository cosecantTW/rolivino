import { useState } from 'react';
import type { Item } from '../../../types/item';
import type { PreRunSetupStep } from '../../../types/universe';
import { useI18n } from '../../i18n';

type SelectItemsStep = Extract<PreRunSetupStep, { kind: 'select_items' }>;

interface Props {
  step: SelectItemsStep;
  availableItems: Item[];
  onConfirm: (itemIds: string[]) => void;
  onBack?: () => void;
  onCancel: () => void;
}

export function SelectItems({ step, availableItems, onConfirm, onBack, onCancel }: Props) {
  const { t, loc } = useI18n();
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= step.max_slots) {
        // For single-slot picks, replace; for multi-slot, append unless full.
        if (step.max_slots === 1) return [id];
        return prev;
      }
      return [...prev, id];
    });
  }

  if (availableItems.length === 0) {
    return (
      <div className="rl-step">
        <div className="rl-step__header">
          <div className="rl-step__breadcrumb">{t('prerun.breadcrumb.items')}</div>
          <h2 className="rl-step__title">{t('prerun.items.title')}</h2>
          <p className="rl-step__desc">{t('prerun.items.empty')}</p>
        </div>
        <div className="rl-step__footer">
          {onBack ? (
            <button type="button" onClick={onBack}>
              {t('menu.back')}
            </button>
          ) : (
            <button type="button" onClick={onCancel}>
              {t('common.cancel')}
            </button>
          )}
          <button type="button" onClick={() => onConfirm([])}>
            {t('common.continue')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rl-step">
      <div className="rl-step__header">
        <div className="rl-step__breadcrumb">{t('prerun.breadcrumb.items')}</div>
        <h2 className="rl-step__title">{t('prerun.items.title')}</h2>
        <p className="rl-step__desc">{t('prerun.items.body', { max: step.max_slots })}</p>
      </div>
      <div className="rl-grid">
        {availableItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className="rl-selectable"
            data-selected={selected.includes(item.id) ? 'true' : 'false'}
            onClick={() => toggle(item.id)}
          >
            <div className="rl-selectable__title">{loc(item.name)}</div>
            <div className="rl-selectable__desc">{loc(item.description)}</div>
          </button>
        ))}
      </div>
      <div className="rl-step__footer">
        {onBack ? (
          <button type="button" onClick={onBack}>
            {t('menu.back')}
          </button>
        ) : (
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
        <span className="rl-step__hint">
          {t('prerun.items.selected', { count: selected.length, max: step.max_slots })}
        </span>
        <button type="button" onClick={() => onConfirm(selected)}>
          {selected.length === 0 ? t('prerun.items.skip') : t('common.continue')}
        </button>
      </div>
    </div>
  );
}
