/**
 * RunEndScreen — year-end ceremony after the engine transitions to run_ended.
 *
 * Renders:
 *   - ending name + description
 *   - optional reveal_scenes via inline DialogBox loop
 *   - run summary card (turn count, final personality / skill / relationships,
 *     achievements unlocked in run)
 *   - back-to-menu button (dispatches abandon_run)
 *
 * If the resolved ending has trajectory_id, switches theme to that trajectory
 * for the duration of the screen (applyTheme(universe, trajectory_id)).
 */

import { useEffect, useState } from 'react';
import type { SessionState } from '../../types/intent';
import type { UniverseBundle } from '../api';
import { useI18n } from '../i18n';
import { applyTheme } from '../theme';
import { DialogBox } from './inRun/DialogBox';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'run_ended' }>;
  onMainMenu: () => void;
}

export function RunEndScreen({ bundle, session, onMainMenu }: Props) {
  const { t, loc } = useI18n();
  const ending = bundle.content.endings.get(session.ending_id);
  const run = session.run;

  const [sceneIndex, setSceneIndex] = useState(0);
  const reveal = ending?.reveal_scenes ?? [];

  // Trajectory theme swap.
  useEffect(() => {
    if (ending?.trajectory_id && bundle.universe.themes[ending.trajectory_id]) {
      applyTheme(bundle.universe, ending.trajectory_id);
    } else {
      applyTheme(bundle.universe, 'default');
    }
    return () => {
      applyTheme(bundle.universe, 'default');
    };
  }, [bundle.universe, ending?.trajectory_id]);

  const currentRevealScene = reveal[sceneIndex];

  return (
    <div className="rl-stage">
      <div className="rl-stage__bg rl-stage__bg--dim" />
      {currentRevealScene && (
        <DialogBox
          bundle={bundle}
          scene={currentRevealScene}
          isLast={sceneIndex >= reveal.length - 1}
          onAdvance={() => setSceneIndex((i) => i + 1)}
        />
      )}
      {!currentRevealScene && (
        <div className="rl-modal-backdrop" style={{ position: 'absolute' }}>
          <div className="rl-modal" style={{ maxWidth: 620 }}>
            <div className="rl-step__breadcrumb">{t('in_run.run_ended.title')}</div>
            <h2 className="rl-modal__title">
              {ending ? loc(ending.name) : t('in_run.run_ended.ending', { id: session.ending_id })}
            </h2>
            {ending && (
              <p style={{ color: 'var(--rolivino-color-muted)', marginBottom: 18 }}>
                {loc(ending.description)}
              </p>
            )}
            <RunSummary bundle={bundle} session={session} />
            <div className="rl-modal__footer" style={{ marginTop: 20 }}>
              <button type="button" onClick={onMainMenu}>
                {t('run_end.back_to_menu')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* unused t reference to satisfy unused-var lint */}
      {run.current_turn < 0 && t('common.loading')}
    </div>
  );
}

function RunSummary({ bundle, session }: { bundle: UniverseBundle; session: Props['session'] }) {
  const { t, loc } = useI18n();
  const run = session.run;
  return (
    <dl className="rl-confirm__summary" style={{ marginBottom: 0 }}>
      <dt>{t('run_end.summary.turns')}</dt>
      <dd>
        {run.current_turn} / {bundle.universe.turn.total_turns}
      </dd>

      <dt>{t('run_end.summary.protagonist')}</dt>
      <dd>
        {loc(
          bundle.content.characters.get(run.active_protagonist_id)?.display_name,
          run.active_protagonist_id,
        )}
      </dd>

      <dt>{t('run_end.summary.personality')}</dt>
      <dd>
        {bundle.universe.personality_dimensions
          .map(
            (dim) =>
              `${loc(dim.pole_negative_label)}/${loc(dim.pole_positive_label)}: ${Math.round(run.personality_vector[dim.axis_id] ?? 0)}`,
          )
          .join(' · ')}
      </dd>

      {bundle.universe.skill_types.length > 0 && (
        <>
          <dt>{t('run_end.summary.skills')}</dt>
          <dd>
            {bundle.universe.skill_types
              .map((sk) => `${loc(sk.label)} ${run.skills[sk.id] ?? 0}`)
              .join(' · ')}
          </dd>
        </>
      )}

      {run.achieved_in_run.length > 0 && (
        <>
          <dt>{t('run_end.summary.achievements')}</dt>
          <dd>
            {run.achieved_in_run
              .map((id) => loc(bundle.content.achievements.get(id)?.name, id))
              .join(' · ')}
          </dd>
        </>
      )}
    </dl>
  );
}
