/**
 * ContentLibrary — full set of content for a single universe.
 * Loaded once at universe init and treated as read-only by the engine.
 */

import type { Event } from './event';

// Forward-declared content types defined in later stages (6-8).
export type Character = unknown;
export type Location = unknown;
export type Action = unknown;
export type Item = unknown;
export type Achievement = unknown;
export type Ending = unknown;

/** Read-only content library, keyed by id. */
export interface ContentLibrary {
  events: Map<string, Event>;
  characters: Map<string, Character>;
  locations: Map<string, Location>;
  actions: Map<string, Action>;
  items: Map<string, Item>;
  achievements: Map<string, Achievement>;
  endings: Map<string, Ending>;
}
