/**
 * Shop — a list of items for sale, attached to a Location.
 * The engine handles purchase via the purchase_item Intent against the current location's shop.
 */

import type { Condition } from './condition';
import type { LocalizedString } from './universe';

/** A single sale entry within a Shop. */
export interface ShopListing {
  item_id: string;
  price: { resource_id: string; amount: number };
  /** When this listing is purchasable. Undefined = always available. */
  availability?: Condition;
}

export interface Shop {
  id: string;
  name: LocalizedString;
  description?: LocalizedString;
  listings: ShopListing[];
}
