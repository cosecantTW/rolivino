import { useEffect, useState } from 'react';
import { fetchUniverses } from '../api';
import { useI18n } from '../i18n';
import type { UniverseManifest } from '../../types/manifest';

interface Props {
  onSelect: (manifest: UniverseManifest) => void;
}

export function UniversePicker({ onSelect }: Props) {
  const { t, loc } = useI18n();
  const [universes, setUniverses] = useState<UniverseManifest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchUniverses()
      .then((list) => {
        if (!cancelled) setUniverses(list);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error !== null) {
    return (
      <div className="rl-banner rl-banner--error" role="alert">
        {t('common.error.fetch', { message: error })}
      </div>
    );
  }

  if (universes === null) {
    return <div className="rl-empty">{t('common.loading')}</div>;
  }

  if (universes.length === 0) {
    return (
      <div className="rl-empty">
        <h2>{t('picker.empty.title')}</h2>
        <p>{t('picker.empty.body', { cmd: 'bun run pack:universe <src-dir>' })}</p>
        <p>
          <code>bun run pack:universe test/fixtures/micro_universe</code>
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ textAlign: 'center', marginBottom: '24px' }}>{t('picker.title')}</h1>
      <div className="rl-picker">
        {universes.map((m) => (
          <button
            key={m.id}
            type="button"
            className="rl-card"
            onClick={() => onSelect(m)}
            aria-label={loc(m.name)}
          >
            <div className="rl-card__title">{loc(m.name)}</div>
            <div className="rl-card__meta">
              {t('picker.meta', {
                version: m.version,
                locales: m.supported_locales.join(' · '),
              })}
            </div>
            <div className="rl-card__desc">{loc(m.description)}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
