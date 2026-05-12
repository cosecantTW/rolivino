/**
 * Location — a place the player visits. The background image is rendered full-bleed
 * when the player is at this location; outgoing connections render as clickable hotspots
 * positioned within the background (door, gate, road, etc.) so navigation feels diegetic.
 */

import type { Condition } from './condition';
import type { LocalizedString } from './universe';

/** A clickable exit drawn into THIS location's background, taking the player to another location. */
export interface LocationConnection {
  /** Target location id. */
  to_location_id: string;
  /** Normalized 0..1 coordinates of the hotspot on this location's background image. */
  button_position: { x: number; y: number };
  /** Optional override label (e.g. "Through the gate") shown on the hotspot. Falls back to target.name. */
  label?: LocalizedString;
}

export interface Location {
  id: string;
  name: LocalizedString;
  description?: LocalizedString;

  /** Deprecated: legacy normalized coordinate from the overhead-map era. Optional + unused by the runtime. */
  position?: { x: number; y: number };

  /** Default background image asset path (used when no scene background_override). */
  background_image: string;
  /** Accessibility alt text for background_image (TTS / screen readers). */
  background_alt?: LocalizedString;

  /** Tags for filtering ('indoor' / 'outdoor' / 'academic' / 'social' / 'shop'). */
  tags?: string[];

  /** Condition for this location to appear / be reachable. Defaults to always-visible. */
  discoverability?: Condition;

  /** Action ids selectable at this location. */
  available_action_ids: string[];

  /**
   * Outgoing navigation links. Each connection becomes a clickable hotspot drawn over
   * this location's background at button_position. Movement via move_to_location intent
   * does not cost resources; actions that need movement should bake it into their effects.
   */
  connections?: LocationConnection[];

  /** Optional shop attached to this location. Engine routes purchase_item Intent here. */
  shop_id?: string;
}
