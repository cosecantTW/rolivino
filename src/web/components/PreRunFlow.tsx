import { useEffect, useMemo, useState } from 'react';
import { generateInitialSeed } from '../../engine/rng';
import type { Character } from '../../types/character';
import type { Intent, SessionState } from '../../types/intent';
import type { PlayerProgress } from '../../types/progress';
import type { UniverseBundle } from '../api';
import { useI18n } from '../i18n';
import { DepartureConfirmation } from './preRun/DepartureConfirmation';
import { DiscreteChoice } from './preRun/DiscreteChoice';
import { SelectItems } from './preRun/SelectItems';
import { SelectProtagonist } from './preRun/SelectProtagonist';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'pre_run' }>;
  progress: PlayerProgress;
  dispatch: (intent: Intent) => void;
  onCancel: () => void;
}

export function PreRunFlow({ bundle, session, progress, dispatch, onCancel }: Props) {
  const { t } = useI18n();
  const steps = bundle.universe.pre_run_setup_steps;
  const [stepIndex, setStepIndex] = useState(0);
  const universeId = bundle.universe.id;
  const characters = bundle.content.characters;

  // Reset step index when the bundle changes; universeId is the trigger value, not a read dependency.
  // biome-ignore lint/correctness/useExhaustiveDependencies: universeId is intentionally the trigger; effect body only resets state.
  useEffect(() => {
    setStepIndex(0);
  }, [universeId]);

  // Memoise protagonist list at top level; safe before any conditional return.
  const protagonists = useMemo<Character[]>(
    () => Array.from(characters.values()).filter((c) => c.is_protagonist),
    [characters],
  );

  const step = steps[stepIndex];
  if (!step) {
    return <div className="rl-empty">{t('common.loading')}</div>;
  }

  function advance() {
    setStepIndex((i) => i + 1);
  }

  function back() {
    setStepIndex((i) => Math.max(0, i - 1));
  }

  if (step.kind === 'select_protagonist') {
    return (
      <SelectProtagonist
        universeId={bundle.manifest.id}
        protagonists={protagonists}
        defaultId={session.selections.protagonist_id}
        onCancel={onCancel}
        onConfirm={(id) => {
          dispatch({ kind: 'select_protagonist', protagonist_id: id });
          advance();
        }}
      />
    );
  }

  if (step.kind === 'discrete_choice') {
    return (
      <DiscreteChoice
        step={step}
        onBack={stepIndex > 0 ? back : undefined}
        onCancel={onCancel}
        onConfirm={(optionId) => {
          dispatch({ kind: 'select_discrete_option', step_id: step.step_id, option_id: optionId });
          advance();
        }}
      />
    );
  }

  if (step.kind === 'select_items') {
    const unlocked = progress.unlocked_item_library
      .map((id) => bundle.content.items.get(id))
      .filter(
        (it): it is NonNullable<typeof it> => it !== undefined && it.activation.kind === 'loadout',
      );
    return (
      <SelectItems
        step={step}
        availableItems={unlocked}
        onBack={stepIndex > 0 ? back : undefined}
        onCancel={onCancel}
        onConfirm={(ids) => {
          dispatch({ kind: 'select_items', item_ids: ids });
          advance();
        }}
      />
    );
  }

  if (step.kind === 'departure_confirmation') {
    const protagonist = protagonists.find((p) => p.id === session.selections.protagonist_id);
    return (
      <DepartureConfirmation
        universe={bundle.universe}
        content={bundle.content}
        protagonist={protagonist}
        discreteChoices={session.selections.discrete_choices}
        selectedItemIds={session.selections.item_ids}
        onBack={stepIndex > 0 ? back : undefined}
        onCancel={onCancel}
        onConfirm={() => {
          dispatch({ kind: 'confirm_departure', initial_rng_seed: generateInitialSeed() });
        }}
      />
    );
  }

  return null;
}
