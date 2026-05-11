import { useState } from 'react';
import { assetUrl } from '../api';

interface Props {
  universeId: string;
  /** Asset path relative to the universe content root. */
  imagePath?: string;
  /** Used as the fallback letter when no image is available or it fails to load. */
  fallbackLabel: string;
  /** Optional accessible alt text. */
  alt?: string;
  /** CSS class override; defaults to ".rl-portrait". */
  className?: string;
}

export function Portrait({ universeId, imagePath, fallbackLabel, alt, className }: Props) {
  const [failed, setFailed] = useState(false);
  const showImage = !!imagePath && !failed;
  const initial = (fallbackLabel.trim()[0] ?? '?').toUpperCase();
  return (
    <div className={className ?? 'rl-portrait'} aria-hidden={alt ? undefined : true}>
      {showImage ? (
        <img
          src={assetUrl(universeId, imagePath)}
          alt={alt ?? ''}
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}
