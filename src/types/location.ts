/**
 * Location — a map node where the player can perform actions.
 * Multiple actions per location render as a sub-menu after click.
 */

import type { Condition } from './condition';
import type { LocalizedString } from './universe';

export interface Location {
  id: string;
  name: LocalizedString;
  description?: LocalizedString;

  /** Map position in 0..1 normalized coordinates. */
  position: { x: number; y: number };

  /** Default background image asset path (used when no scene background_override). */
  background_image: string;
  /** Accessibility alt text for background_image (TTS / screen readers). */
  background_alt?: LocalizedString;

  /** Tags for filtering ('indoor' / 'outdoor' / 'academic' / 'social' / 'shop'). */
  tags?: string[];

  /** Condition for this location to appear on the map. Defaults to always-visible. */
  discoverability?: Condition;

  /** Action ids selectable at this location. Empty = decorative-only node. */
  available_action_ids: string[];

  /** Optional shop attached to this location. Engine routes purchase_item Intent here. */
  shop_id?: string;
}
