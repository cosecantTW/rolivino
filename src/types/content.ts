/**
 * ContentLibrary — full set of content for a single universe.
 * Loaded once at universe init and treated as read-only by the engine.
 */

import type { Event } from './event';
import type { Character } from './character';
import type { Location } from './location';
import type { Action } from './action';

// Forward-declared content types defined in later stages (7-8).
export type Item = unknown;
export type Achievement = unknown;
export type Ending = unknown;

export interface ContentLibrary {
  events: Map<string, Event>;
  characters: Map<string, Character>;
  locations: Map<string, Location>;
  actions: Map<string, Action>;
  items: Map<string, Item>;
  achievements: Map<string, Achievement>;
  endings: Map<string, Ending>;
}
