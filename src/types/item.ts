/**
 * Item — three categories with distinct lifecycles.
 * See docs/content_authoring.md for category-specific story-gating rules.
 */

import type { LocalizedString } from './universe';
import type { Condition } from './condition';
import type { Effect } from './effect';

/**
 * Restricted Effect subset valid for passive items.
 * Passive items are queried (derived) by the engine, not applied as mutations.
 * Limiting to modifier-style effects prevents accidental duplication or one-shot misuse.
 */
export type PassiveEffect =
  | { kind: 'resource_max_modifier'; resource_id: string; delta: number }
  | { kind: 'resource_per_turn_modifier'; resource_id: string; delta: number };

/** When and how an item's effects activate. */
export type ItemActivation =
  | { kind: 'loadout'; effects: Effect[] }
  | { kind: 'passive'; effects: PassiveEffect[]; activation_conditions?: Condition }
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

  /** Unique items: only one copy can be held at a time; second purchase / grant is rejected. */
  unique?: boolean;

  /** Default price when listed in shops. ShopListing.price overrides if set. */
  default_price?: { resource_id: string; amount: number };

  activation: ItemActivation;
}
