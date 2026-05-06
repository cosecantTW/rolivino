/**
 * Item — three categories with distinct lifecycles.
 * See docs/content_authoring.md for category-specific story-gating rules.
 */

import type { LocalizedString } from './universe';
import type { Condition } from './condition';
import type { Effect } from './effect';

/** When and how an item's effects activate. */
export type ItemActivation =
  /**
   * Category A — pre-run loadout perk.
   * Effects applied at run start; persistent throughout the run.
   * Must NOT gate story (no flag_set or queue_event in effects).
   */
  | { kind: 'loadout'; effects: Effect[] }

  /**
   * Category B — in-run passive item.
   * Effects active while item is in inventory.
   * activation_conditions optionally gate when the effects apply (default: always while held).
   * Effects should be modifier-style (resource_*_modifier); for one-shot bonuses use events.
   * MAY gate story (key opens location, item enables choice, etc.) — in-run gating is acceptable.
   */
  | { kind: 'passive'; effects: Effect[]; activation_conditions?: Condition }

  /**
   * Category C — in-run consumable.
   * Effects applied once when player issues use_item Intent; inventory count decremented.
   * MAY gate story (give item to NPC to advance plot).
   */
  | { kind: 'consumable'; effects: Effect[] };

export interface Item {
  id: string;
  name: LocalizedString;
  description: LocalizedString;

  /** Description shown in Codex when player has not yet unlocked this item. */
  hint_when_locked?: LocalizedString;

  /** Player-facing icon asset path. */
  icon?: string;

  /** Free-form tags ('starter', 'cross_run_reward', 'shop', 'key', 'gift'). */
  tags?: string[];

  /** Default price when listed in shops. Shops may override. Undefined = not shop-sold. */
  default_price?: { resource_id: string; amount: number };

  activation: ItemActivation;
}
