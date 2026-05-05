/**
 * Item — pre-run loadout perks and in-run consumables (Slay the Spire-style relics + shop items).
 * Items never gate story content; effects are mechanical only.
 * See docs/content_authoring.md (principle 3: Items as Relics).
 */

import type { LocalizedString } from './universe';
import type { Effect } from './effect';

/** When and how an item's effects activate. */
export type ItemActivation =
  /** Applied at run start when item is in loadout. Effects persist for the run via duration: 'this_run'. */
  | { kind: 'permanent_perk'; effects: Effect[] }
  /** Applied when player issues use_item Intent. Inventory count decremented; effects fire once. */
  | { kind: 'consumable'; effects: Effect[] };

export interface Item {
  id: string;
  name: LocalizedString;
  description: LocalizedString;

  /** Description shown in Codex when player has not yet unlocked this item. */
  hint_when_locked?: LocalizedString;

  /** Player-facing icon asset path. */
  icon?: string;

  /** Free-form tags ('starter', 'cross_run_reward', 'shop'). */
  tags?: string[];

  /** Default price when listed in shops. Shops may override. Undefined = not shop-sold. */
  default_price?: { resource_id: string; amount: number };

  activation: ItemActivation;
}
