/**
 * EndTurnConfirm — confirmation prompt shown when end_turn would convert
 * leftover resources via Universe.turn.end_turn_conversions. The reducer
 * applies the conversion deterministically; this modal exists purely so the
 * player understands the trade and doesn't dismiss it accidentally.
 */

import type { RunState } from '../../../types/runstate';
import type { EndTurnConversion } from '../../../types/universe';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

interface Props {
  bundle: UniverseBundle;
  run: RunState;
  /** Pre-computed conversions that will actually fire (from-resource > 0). */
  effectiveConversions: EndTurnConversion[];
  onConfirm: () => void;
  onCancel: () => void;
}

export function EndTurnConfirm({ bundle, run, effectiveConversions, onConfirm, onCancel }: Props) {
  const { t, loc } = useI18n();

  function resourceLabel(id: string): string {
    return loc(bundle.universe.resource_types.find((r) => r.id === id)?.label, id);
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop is a decorative close affordance; cancel button + Escape provide accessible alternatives.
    <div
      className="rl-modal-backdrop"
      onClick={onCancel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div
        className="rl-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('in_run.end_turn_confirm.title')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        style={{ maxWidth: 440 }}
      >
        <div className="rl-modal__title">{t('in_run.end_turn_confirm.title')}</div>
        <p className="rl-ribbon__detail-desc">{t('in_run.end_turn_confirm.body')}</p>
        <ul className="rl-end-turn-confirm__list">
          {effectiveConversions.map((conv) => {
            const fromAmt = run.resources[conv.from_resource_id] ?? 0;
            const grant = Math.round(fromAmt * conv.rate);
            return (
              <li key={`${conv.from_resource_id}->${conv.to_resource_id}`}>
                <b>{fromAmt}</b> {resourceLabel(conv.from_resource_id)}
                {' → '}
                <b>+{grant}</b> {resourceLabel(conv.to_resource_id)}
              </li>
            );
          })}
        </ul>
        <div className="rl-modal__footer">
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="rl-ribbon__detail-go"
            onClick={onConfirm}
            style={{ marginLeft: 8 }}
          >
            {t('in_run.end_turn_confirm.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
