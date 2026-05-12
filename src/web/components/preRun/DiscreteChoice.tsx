import { useState } from 'react';
import type { PreRunSetupStep } from '../../../types/universe';
import { useI18n } from '../../i18n';

type DiscreteStep = Extract<PreRunSetupStep, { kind: 'discrete_choice' }>;

interface Props {
  step: DiscreteStep;
  onConfirm: (optionId: string) => void;
  onBack?: () => void;
  onCancel: () => void;
}

export function DiscreteChoice({ step, onConfirm, onBack, onCancel }: Props) {
  const { t, loc } = useI18n();
  const [selected, setSelected] = useState<string | undefined>(step.options[0]?.id);
  return (
    <div className="rl-step">
      <div className="rl-step__header">
        <div className="rl-step__breadcrumb">{t('prerun.breadcrumb.discrete')}</div>
        <h2 className="rl-step__title">{loc(step.title)}</h2>
        {step.description && <p className="rl-step__desc">{loc(step.description)}</p>}
      </div>
      <div className="rl-grid">
        {step.options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className="rl-selectable"
            data-selected={opt.id === selected ? 'true' : 'false'}
            onClick={() => setSelected(opt.id)}
          >
            <div className="rl-selectable__title">{loc(opt.label)}</div>
            {opt.description && <div className="rl-selectable__desc">{loc(opt.description)}</div>}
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
        <button type="button" disabled={!selected} onClick={() => selected && onConfirm(selected)}>
          {t('common.continue')}
        </button>
      </div>
    </div>
  );
}
