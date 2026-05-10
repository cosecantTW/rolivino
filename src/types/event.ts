/**
 * Event — the primary content unit. A trigger condition,
 * a sequence of dialog scenes, optional player choices, and outcomes.
 * See docs/content_authoring.md for design principles.
 */

import type { Condition } from './condition';
import type { Effect } from './effect';
import type { LocalizedString } from './universe';

/** A single dialog or description segment. */
export interface Scene {
  /** character_id, 'narrator', or undefined for unattributed description. */
  speaker?: string;
  text: LocalizedString;
  /** Speaker portrait variant (e.g. 'happy', 'shocked'). Looked up via Character.portraits. */
  portrait_state?: string;
  /** Override the location's default background image for this scene. */
  background_override?: string;
  /** Accessibility alt text for the speaker portrait variant (TTS / screen readers). */
  portrait_alt?: LocalizedString;
  /** Accessibility alt text for background_override (TTS / screen readers). */
  background_alt?: LocalizedString;
}

/** A player-selectable option within an event. */
export interface Choice {
  id: string;
  text: LocalizedString;
  /** Predicate determining whether this choice is selectable. */
  requires?: Condition;
  /** How to render the choice when requires fails. Default: 'gray'. */
  unmet_display?: 'gray' | 'hide';
  /** Hint text shown alongside grayed choice (descriptive, not numeric). */
  unmet_hint?: LocalizedString;
  /** Mutations applied in array order when this choice is taken. */
  effects?: Effect[];
  /** Jump to another event after applying effects. */
  branch_to_event_id?: string;
}

/** A content unit comprising trigger, scenes, choices, and outcomes. */
export interface Event {
  id: string;
  title: LocalizedString;

  trigger: Condition;
  /** Forced events fire at turn-start regardless of probability. */
  forced?: boolean;
  /** Roll value 0-1 for natural events. Default 1 (always). Forced events ignore. */
  probability?: number;
  once_per_run?: boolean;
  once_per_save?: boolean;
  /** Maximum times this event may fire within a single run. Useful for capping random filler. */
  max_occurrences_per_run?: number;

  scenes: Scene[];
  choices?: Choice[];
  /** Mutations applied unconditionally at event end (regardless of choice). */
  outcomes?: Effect[];

  /** Dev-time grouping id for character story arcs and extremity arcs. Runtime ignores. */
  arc_id?: string;
  /** Dev-time suggested order within an arc. Used by lint and visualization. Runtime ignores. */
  sequence_index?: number;
  /** Free-form authoring tags (not consumed by reducer). */
  tags?: string[];
}
