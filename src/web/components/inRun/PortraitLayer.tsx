import { Portrait } from '../Portrait';
import { useI18n } from '../../i18n';
import type { UniverseBundle } from '../../api';

interface Props {
  bundle: UniverseBundle;
  /** Character id whose portrait to show; undefined or 'narrator' = hide portrait. */
  characterId?: string;
  portraitState?: string;
}

export function PortraitLayer({ bundle, characterId, portraitState }: Props) {
  const { loc } = useI18n();
  const anchor = bundle.universe.ui_layout?.portrait_anchor ?? 'center';
  if (!characterId || characterId === 'narrator') return null;
  const character = bundle.content.characters.get(characterId);
  if (!character) return null;
  const state = portraitState ?? 'neutral';
  const path = character.portraits[state] ?? character.portraits.neutral;
  const label = loc(character.display_name);
  const alt = loc(character.portrait_alts?.[state], label);
  return (
    <div className="rl-portrait-layer" data-anchor={anchor}>
      {path ? (
        <img
          src={`/content/${encodeURIComponent(bundle.manifest.id)}/${path
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`}
          alt={alt}
          className="rl-portrait-layer__sprite"
          onError={(e) => {
            // Hide on 404 instead of showing a broken-image icon.
            (e.currentTarget as HTMLImageElement).style.display = 'none';
            const ph = e.currentTarget.nextElementSibling as HTMLElement | null;
            if (ph) ph.style.display = 'flex';
          }}
        />
      ) : null}
      <div
        className="rl-portrait-layer__placeholder"
        style={{ display: path ? 'none' : 'flex' }}
      >
        {(label.trim()[0] ?? '?').toUpperCase()}
      </div>
    </div>
  );
}
