/**
 * Ending — outcome resolved at the end of a run.
 * EndingResolver picks the highest-priority Ending whose trigger evaluates true against the final RunState.
 */

import type { LocalizedString } from './universe';
import type { Condition } from './condition';
import type { Effect } from './effect';
import type { Scene } from './event';

export interface Ending {
  id: string;
  name: LocalizedString;
  /** Player-facing description shown after the year-end ceremony reveals this ending. */
  description: LocalizedString;

  /** Vague hint shown in Codex when not yet unlocked. */
  hint_when_locked?: LocalizedString;

  /** Predicate evaluated against final RunState at run end. */
  trigger: Condition;

  /** Higher priority wins when multiple endings match. The fallback ending should have a very low (often negative) priority. */
  priority: number;

  /** Family for Codex grouping ('academic' / 'social' / 'romance' / 'extreme' / 'true'). */
  family?: string;

  /** Trajectory id feeding into ThemeResolver for the next run's theme. Maps to universe.themes. */
  trajectory_id?: string;

  /** Effects applied when this ending unlocks (typically cross-run unlocks via unlock_item). */
  rewards?: Effect[];

  /** Optional cinematic scenes appended to the standard year-end ceremony. */
  reveal_scenes?: Scene[];

  tags?: string[];
}
