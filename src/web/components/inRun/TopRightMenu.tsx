/**
 * Top-right system menu — dropdown with destructive / save options.
 * Currently surfaces: Abandon run (immediate) + Save & exit (greyed; save layer pending).
 */

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';

interface Props {
  onAbandon: () => void;
  onSaveAndExit?: () => void;
}

export function TopRightMenu({ onAbandon, onSaveAndExit }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="rl-menu-top-right" ref={rootRef}>
      <button
        type="button"
        className="rl-menu-top-right__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('in_run.menu.aria')}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="currentColor">
          <circle cx="3" cy="9" r="1.6" />
          <circle cx="9" cy="9" r="1.6" />
          <circle cx="15" cy="9" r="1.6" />
        </svg>
      </button>
      {open && (
        <div className="rl-menu-top-right__dropdown rl-overlay" role="menu">
          <button
            type="button"
            className="rl-menu-top-right__item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onAbandon();
            }}
          >
            {t('in_run.menu.abandon')}
          </button>
          <button
            type="button"
            className="rl-menu-top-right__item"
            role="menuitem"
            disabled={!onSaveAndExit}
            onClick={() => {
              setOpen(false);
              onSaveAndExit?.();
            }}
          >
            {t('in_run.menu.save_and_exit')}
          </button>
        </div>
      )}
    </div>
  );
}
