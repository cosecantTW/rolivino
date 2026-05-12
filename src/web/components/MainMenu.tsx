import type { UniverseBundle } from '../api';
import { useI18n } from '../i18n';

interface Props {
  bundle: UniverseBundle;
  onStartNewRun: () => void;
  onBack: () => void;
}

export function MainMenu({ bundle, onStartNewRun, onBack }: Props) {
  const { t, loc } = useI18n();
  return (
    <div className="rl-menu">
      <h1 className="rl-menu__title">{loc(bundle.universe.name)}</h1>
      <p className="rl-menu__subtitle">{loc(bundle.universe.description)}</p>
      <div className="rl-menu__actions">
        <button type="button" onClick={onStartNewRun}>
          {t('menu.new_run')}
        </button>
        <button type="button" disabled>
          {t('menu.continue')}
        </button>
        <button type="button" onClick={onBack}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
