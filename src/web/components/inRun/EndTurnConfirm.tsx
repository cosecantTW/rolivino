/**
 * EndTurnConfirm — confirmation prompt shown when end_turn would convert or
 * drain leftover resources via Universe.turn.end_turn_conversions.
 *
 * `entries` is the productive list (actualGain > 0). `wastedEntries` is every
 * conversion whose from-resource would be drained, even if the to-resource is
 * already capped. We always show the modal whenever wastedEntries is non-empty
 * so the player understands they're spending leftover X. The list filters to
 * gainful rows; when nothing meaningful is gained, a single fallback line
 * explains what's being lost.
 */

import type { EndTurnConversion } from '../../../types/universe';
import type { UniverseBundle } from '../../api';
import { useI18n } from '../../i18n';

export interface ConversionEntry {
  conv: EndTurnConversion;
  fromAmt: number;
  actualGain: number;
}

interface Props {
  bundle: UniverseBundle;
  /** Conversions that will actually grant something. */
  entries: ConversionEntry[];
  /** Every conversion whose from-resource will be drained, regardless of clamp. */
  wastedEntries: ConversionEntry[];
  onConfirm: () => void;
  onCancel: () => void;
}

export function EndTurnConfirm({ bundle, entries, wastedEntries, onConfirm, onCancel }: Props) {
  const { t, loc } = useI18n();

  function resourceLabel(id: string): string {
    return loc(bundle.universe.resource_types.find((r) => r.id === id)?.label, id);
  }

  const lostOnlyEntries = wastedEntries.filter((e) => e.actualGain === 0);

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

        {entries.length > 0 && (
          <ul className="rl-end-turn-confirm__list">
            {entries.map(({ conv, fromAmt, actualGain }) => (
              <li key={`${conv.from_resource_id}->${conv.to_resource_id}`}>
                <b>{fromAmt}</b> {resourceLabel(conv.from_resource_id)}
                {' → '}
                <b>+{actualGain}</b> {resourceLabel(conv.to_resource_id)}
              </li>
            ))}
          </ul>
        )}

        {lostOnlyEntries.length > 0 && (
          <ul className="rl-end-turn-confirm__list rl-end-turn-confirm__list--lost">
            {lostOnlyEntries.map(({ conv, fromAmt }) => (
              <li key={`lost:${conv.from_resource_id}`}>
                {t('in_run.end_turn_confirm.lost', {
                  amount: fromAmt,
                  resource: resourceLabel(conv.from_resource_id),
                })}
              </li>
            ))}
          </ul>
        )}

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
