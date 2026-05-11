import { useEffect, useState } from 'react';
import { type UniverseBundle, fetchUniverse } from './api';
import { Header } from './components/Header';
import { MainMenu } from './components/MainMenu';
import { UniversePicker } from './components/UniversePicker';
import { useI18n } from './i18n';
import { applyTheme, clearTheme } from './theme';
import type { UniverseManifest } from '../types/manifest';

type Stage =
  | { kind: 'picking' }
  | { kind: 'loading_universe'; manifest: UniverseManifest }
  | { kind: 'main_menu'; bundle: UniverseBundle }
  | { kind: 'error'; message: string };

export function App() {
  const { t } = useI18n();
  const [stage, setStage] = useState<Stage>({ kind: 'picking' });

  // Apply theme tokens whenever the universe bundle changes.
  useEffect(() => {
    if (stage.kind === 'main_menu') applyTheme(stage.bundle.universe);
    return () => {
      if (stage.kind !== 'main_menu') clearTheme();
    };
  }, [stage]);

  function handlePick(manifest: UniverseManifest) {
    setStage({ kind: 'loading_universe', manifest });
    fetchUniverse(manifest.id)
      .then((bundle) => setStage({ kind: 'main_menu', bundle }))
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
        {stage.kind === 'loading_universe' && <div className="rl-empty">{t('common.loading')}</div>}
        {stage.kind === 'main_menu' && (
          <MainMenu
            bundle={stage.bundle}
            onBack={reset}
            onStartNewRun={() => {
              // Phase 4 wires this to the engine. For now just no-op until pre-run UI exists.
            }}
          />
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
