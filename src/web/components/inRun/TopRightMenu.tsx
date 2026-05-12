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
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <line x1="3" y1="6" x2="17" y2="6" />
          <line x1="3" y1="10" x2="17" y2="10" />
          <line x1="3" y1="14" x2="17" y2="14" />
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
