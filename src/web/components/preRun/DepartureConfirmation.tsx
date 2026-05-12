import type { Character } from '../../../types/character';
import type { ContentLibrary } from '../../../types/content';
import type { DiscreteChoiceOption, PreRunSetupStep, Universe } from '../../../types/universe';
import { useI18n } from '../../i18n';

interface Props {
  universe: Universe;
  content: ContentLibrary;
  protagonist: Character | undefined;
  /** map of step_id -> option_id */
  discreteChoices: Record<string, string>;
  selectedItemIds: string[];
  onConfirm: () => void;
  onBack?: () => void;
  onCancel: () => void;
}

export function DepartureConfirmation({
  universe,
  content,
  protagonist,
  discreteChoices,
  selectedItemIds,
  onConfirm,
  onBack,
  onCancel,
}: Props) {
  const { t, loc } = useI18n();

  const discreteRows: { stepTitle: string; optionLabel: string }[] = [];
  for (const step of universe.pre_run_setup_steps) {
    if (step.kind !== 'discrete_choice') continue;
    const optId = discreteChoices[step.step_id];
    if (!optId) continue;
    const option = step.options.find((o: DiscreteChoiceOption) => o.id === optId);
    if (!option) continue;
    discreteRows.push({
      stepTitle: loc((step as Extract<PreRunSetupStep, { kind: 'discrete_choice' }>).title),
      optionLabel: loc(option.label),
    });
  }

  const itemNames = selectedItemIds.map((id) => loc(content.items.get(id)?.name, id));

  return (
    <div className="rl-step">
      <div className="rl-confirm">
        <h2 className="rl-confirm__title">{t('prerun.depart.title')}</h2>
        <dl className="rl-confirm__summary">
          {protagonist && (
            <>
              <dt>{t('prerun.depart.protagonist')}</dt>
              <dd>{loc(protagonist.display_name)}</dd>
            </>
          )}
          {discreteRows.map((row) => (
            <div key={row.stepTitle}>
              <dt>{row.stepTitle}</dt>
              <dd>{row.optionLabel}</dd>
            </div>
          ))}
          <dt>{t('prerun.depart.items')}</dt>
          <dd>{itemNames.length === 0 ? t('prerun.depart.items_none') : itemNames.join(' · ')}</dd>
        </dl>
        <div className="rl-confirm__actions">
          {onBack ? (
            <button type="button" onClick={onBack} style={{ background: 'transparent' }}>
              {t('menu.back')}
            </button>
          ) : (
            <button type="button" onClick={onCancel} style={{ background: 'transparent' }}>
              {t('common.cancel')}
            </button>
          )}
          <button type="button" onClick={onConfirm}>
            {t('prerun.depart.button')}
          </button>
        </div>
      </div>
    </div>
  );
}
