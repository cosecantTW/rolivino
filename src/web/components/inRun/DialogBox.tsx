/**
 * DialogBox — VN-style overlay rendering one scene at a time with click-to-advance.
 * When the final scene is shown and `choices` is provided, the choices replace the
 * advance prompt. Otherwise the dialog closes after the last scene via onDone.
 */

import type { Choice, Scene } from '../../../types/event';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  scene: Scene;
  isLast: boolean;
  /** When provided AND isLast=true, show this list instead of the advance prompt. */
  choices?: { choice: Choice; available: boolean; reason?: string }[];
  onAdvance: () => void;
  onChoice?: (choiceId: string) => void;
}

export function DialogBox({ bundle, scene, isLast, choices, onAdvance, onChoice }: Props) {
  const { t, loc } = useI18n();
  const speaker =
    scene.speaker && scene.speaker !== 'narrator'
      ? bundle.content.characters.get(scene.speaker)
      : undefined;
  const speakerName =
    scene.speaker === 'narrator' ? undefined : speaker ? loc(speaker.display_name) : scene.speaker;

  const position = bundle.universe.ui_layout?.dialog_box_position === 'right' ? 'right' : 'bottom';

  const showingChoices = isLast && !!choices && choices.length > 0;
  const advance = () => {
    if (!showingChoices) onAdvance();
  };

  return (
    <div
      className="rl-dialog"
      data-position={position}
      role="dialog"
      aria-live="polite"
      tabIndex={showingChoices ? -1 : 0}
      onClick={advance}
      onKeyDown={(e) => {
        if (showingChoices) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          advance();
        }
      }}
    >
      {speakerName && <div className="rl-dialog__speaker">{speakerName}</div>}
      <div className="rl-dialog__text">{loc(scene.text)}</div>
      {isLast && choices && choices.length > 0 ? (
        <div className="rl-choices">
          {choices.map(({ choice, available, reason }) => {
            const display = (choice.unmet_display ?? 'gray') === 'hide';
            if (!available && display) return null;
            return (
              <button
                key={choice.id}
                type="button"
                className="rl-selectable rl-choices__item"
                disabled={!available}
                onClick={(e) => {
                  e.stopPropagation();
                  if (available && onChoice) onChoice(choice.id);
                }}
              >
                <span>{loc(choice.text)}</span>
                {!available && reason && <span className="rl-choices__hint"> — {reason}</span>}
                {!available && !reason && choice.unmet_hint && (
                  <span className="rl-choices__hint"> — {loc(choice.unmet_hint)}</span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rl-dialog__advance">{t('in_run.dialog.advance')}</div>
      )}
    </div>
  );
}
