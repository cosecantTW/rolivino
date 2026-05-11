/**
 * Action — a selectable activity at a location.
 * The map presents a Location's actions as a sub-menu after click.
 */

import type { Condition } from './condition';
import type { Effect } from './effect';
import type { Scene } from './event';
import type { LocalizedString } from './universe';

export interface Action {
  id: string;
  label: LocalizedString;
  description?: LocalizedString;

  /** Condition for this action to appear in the map sub-menu. */
  availability?: Condition;
  /** Player-facing preview of likely benefits/tradeoffs; intentionally vague, not numeric UI. */
  effect_hint?: LocalizedString;
  /** Player-facing reason shown when availability fails. */
  unavailable_hint?: LocalizedString;

  /** Resource costs subtracted before effects apply. resource_id -> amount. */
  resource_costs?: Record<string, number>;

  /** Mutations applied immediately on execution, before event scan. */
  effects?: Effect[];
  /** Short narration/dialog shown immediately after this action resolves. */
  result_scenes?: Scene[];

  /** True prompts player to pick a companion from currently-available characters. */
  prompts_companion?: boolean;

  /** Maximum executions per turn. Undefined = unlimited. */
  max_per_turn?: number;

  tags?: string[];
}
