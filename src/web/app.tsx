import { useEffect, useState } from 'react';
import { type UniverseBundle, fetchUniverse } from './api';
import { Header } from './components/Header';
import { InRunShell } from './components/InRunShell';
import { MainMenu } from './components/MainMenu';
import { PreRunFlow } from './components/PreRunFlow';
import { UniversePicker } from './components/UniversePicker';
import { useI18n } from './i18n';
import { useEngine } from './state';
import { applyTheme, clearTheme } from './theme';
import type { UniverseManifest } from '../types/manifest';

type Stage =
  | { kind: 'picking' }
  | { kind: 'loading_universe'; manifest: UniverseManifest }
  | { kind: 'in_universe'; bundle: UniverseBundle }
  | { kind: 'error'; message: string };

export function App() {
  const { t } = useI18n();
  const [stage, setStage] = useState<Stage>({ kind: 'picking' });

  useEffect(() => {
    if (stage.kind === 'in_universe') applyTheme(stage.bundle.universe);
    return () => {
      if (stage.kind !== 'in_universe') clearTheme();
    };
  }, [stage]);

  function handlePick(manifest: UniverseManifest) {
    setStage({ kind: 'loading_universe', manifest });
    fetchUniverse(manifest.id)
      .then((bundle) => setStage({ kind: 'in_universe', bundle }))
      .catch((err: Error) =>
        setStage({ kind: 'error', message: err.message ?? t('common.error.unknown') }),
      );
  }

  function reset() {
    clearTheme();
    setStage({ kind: 'picking' });
  }

  return (
    <div className="rl-app">
      <Header />
      <main className="rl-content">
        {stage.kind === 'picking' && <UniversePicker onSelect={handlePick} />}
        {stage.kind === 'loading_universe' && (
          <div className="rl-empty">{t('common.loading')}</div>
        )}
        {stage.kind === 'in_universe' && (
          <UniverseRunner bundle={stage.bundle} onExitUniverse={reset} />
        )}
        {stage.kind === 'error' && (
          <div className="rl-banner rl-banner--error" role="alert">
            {t('common.error.fetch', { message: stage.message })}
            <div style={{ marginTop: 12 }}>
              <button type="button" onClick={reset}>
                {t('menu.back')}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function UniverseRunner({
  bundle,
  onExitUniverse,
}: {
  bundle: UniverseBundle;
  onExitUniverse: () => void;
}) {
  const { t } = useI18n();
  const engine = useEngine(bundle);

  if (engine.session.kind === 'main_menu') {
    return (
      <MainMenu bundle={bundle} onBack={onExitUniverse} onStartNewRun={engine.startNewRun} />
    );
  }

  if (engine.session.kind === 'pre_run') {
    return (
      <>
        {engine.error && (
          <div className="rl-banner rl-banner--error" role="alert">
            {t('common.error.intent', { reason: describeError(engine.error) })}
          </div>
        )}
        <PreRunFlow
          bundle={bundle}
          session={engine.session}
          progress={engine.progress}
          dispatch={engine.dispatch}
        />
      </>
    );
  }

  if (engine.session.kind === 'in_run') {
    return (
      <InRunShell
        bundle={bundle}
        session={engine.session}
        progress={engine.progress}
        dispatch={engine.dispatch}
        onMainMenu={() => {
          engine.dispatch({ kind: 'abandon_run' });
        }}
      />
    );
  }

  if (engine.session.kind === 'run_ended') {
    return (
      <div className="rl-in-run">
        <h2>{t('in_run.placeholder')}</h2>
        <p style={{ color: 'var(--rolivino-color-muted)' }}>ending: {engine.session.ending_id}</p>
        <button type="button" onClick={engine.returnToMainMenu}>
          {t('menu.back')}
        </button>
      </div>
    );
  }

  return null;
}

function describeError(err: NonNullable<ReturnType<typeof useEngine>['error']>): string {
  switch (err.code) {
    case 'invalid_intent':
      return err.reason;
    case 'invalid_state_transition':
      return err.reason;
    case 'condition_failed':
      return err.condition_path;
    case 'resource_insufficient':
      return `${err.resource_id} (${err.have} / ${err.required})`;
    case 'content_not_found':
      return `${err.ref_type}:${err.id}`;
    case 'max_per_turn_exceeded':
      return err.action_id;
    case 'content_validation_failed':
      return 'content_validation_failed';
    case 'content_snapshot_mismatch':
      return 'content_snapshot_mismatch';
  }
}
