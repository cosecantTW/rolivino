/**
 * Achievement — cross-run progression marker.
 * Evaluated continuously (after each effect application) and at run-end.
 * Once unlocked, persists in PlayerProgress; cannot be re-locked.
 * Unlocking can trigger rewards (typically unlock_item to expand the player's loadout library).
 */

import type { Condition } from './condition';
import type { Effect } from './effect';
import type { LocalizedString } from './universe';

export interface Achievement {
  id: string;
  name: LocalizedString;
  description: LocalizedString;

  /** Vague hint shown in Codex when not yet unlocked. */
  hint_when_locked?: LocalizedString;

  /** Predicate evaluated against (RunState, PlayerProgress); when first true, achievement unlocks. */
  unlock_conditions: Condition;

  /** Effects applied once when this achievement first unlocks (often unlock_item to PlayerProgress library). */
  rewards?: Effect[];

  /** Free-form tags ('tutorial', 'completion', 'challenge', 'hidden'). */
  tags?: string[];

  /** Player-facing icon asset path. */
  icon?: string;
}
