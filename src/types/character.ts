/**
 * Character — NPCs and protagonists.
 * Single type with optional protagonist-only fields gated by is_protagonist.
 * See docs/content_authoring.md for design conventions.
 */

import type { Condition } from './condition';
import type { LocalizedString } from './universe';

/** A reaction rule modifies how this character behaves toward the protagonist when its predicate matches. */
export interface ReactionRule {
  /** Predicate evaluated against (RunState, PlayerProgress); may reference protagonist personality (passive context). */
  when: Condition;
  /** Tone label for dialog variant selection (e.g. 'warm', 'cold', 'flirty', 'stern'). Content references this. */
  tone: string;
  /** Optional bonus relationship gained per interaction while this rule is active. */
  extra_relationship_per_chat?: number;
}

export interface Character {
  id: string;
  display_name: LocalizedString;
  short_description: LocalizedString;

  /** True marks this character as selectable as a player protagonist. */
  is_protagonist?: boolean;

  /**
   * Self-identified gender label. Free-form so authors can support diverse
   * options; common values: 'female' | 'male' | 'nonbinary' | 'fluid' |
   * 'unspecified'. Other characters' reaction_rules can condition on this via
   * the `protagonist_gender_is` Condition. Engine does not interpret the
   * value beyond string equality.
   */
  gender?: string;

  /**
   * Age in years. Optional. Reaction rules can compare via
   * `protagonist_age_in_range`; runs where age is undefined match no
   * age-conditional rule.
   */
  age?: number;

  /** Character's own personality. Engine does not consume this directly; useful for AI content authoring and future NPC matching. */
  base_personality?: Record<string, number>;

  /** Reputation circles this character belongs to. */
  affiliated_circles?: string[];

  /** Free-form tags ('classmate', 'senior', 'love_interest', etc.). */
  tags?: string[];

  /** Portrait variants. Map of portrait_state -> image asset path. Must include 'neutral'. */
  portraits: Record<string, string>;
  /** Accessibility alt text per portrait_state for TTS / screen readers. Optional but recommended. */
  portrait_alts?: Record<string, LocalizedString>;

  /** When/where this character is available for interaction. */
  availability?: Condition;

  /** Reaction rules ordered by priority; engine returns first matching when applying tone/bonus. */
  reaction_rules?: ReactionRule[];

  /** Personality offset applied on top of universe.initial_value when this protagonist is selected. */
  starting_personality_bias?: Record<string, number>;
  /** Starting relationship values keyed by character id. */
  starting_relationships?: Record<string, number>;
  /** Starting reputation values keyed by circle id. */
  starting_reputations?: Record<string, number>;
  /** Starting skill values keyed by skill id. */
  starting_skills?: Record<string, number>;
}
