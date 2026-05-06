/**
 * Ending — outcome resolved at run end.
 * EndingResolver filters by trigger, groups by priority (highest tier first),
 * then within the tier picks the highest score (computed via score_formula).
 */

import type { LocalizedString } from './universe';
import type { Condition } from './condition';
import type { Effect } from './effect';
import type { Scene } from './event';

/** Score formula for tie-breaking within a priority tier. Higher score wins. */
export interface ScoreFormula {
  /** Constant base score. */
  base?: number;

  /** Per-axis weights. Score contribution = weight * axis_value. Negative weights favor negative pole. */
  personality?: Record<string, number>;

  /** Per-skill weights. Score contribution = weight * skill_value. */
  skills?: Record<string, number>;

  /** Per-character relationship weights. */
  relationships?: Record<string, number>;

  /** Per-circle reputation weights. */
  reputations?: Record<string, number>;

  /** Bonus added when a specific flag is set. */
  flag_bonuses?: Record<string, number>;

  /** Custom predicate for advanced scoring. Engine looks up registered handler. */
  custom?: { formula_id: string; args?: Record<string, unknown> };
}

export interface Ending {
  id: string;
  name: LocalizedString;
  description: LocalizedString;

  /** Vague hint shown in Codex when not yet unlocked. */
  hint_when_locked?: LocalizedString;

  /** Predicate evaluated against final RunState at run end. */
  trigger: Condition;

  /** Hard tier — true-end and major endings should rank above the fallback. */
  priority: number;

  /** Soft tie-breaker within the same priority tier. Required when multiple endings share priority. */
  score_formula?: ScoreFormula;

  /** Family for Codex grouping ('academic' / 'social' / 'romance' / 'extreme' / 'true'). */
  family?: string;

  /** Trajectory id feeding into ThemeResolver for the next run's theme. */
  trajectory_id?: string;

  /** Effects applied when this ending unlocks. */
  rewards?: Effect[];

  /** Optional cinematic scenes appended to the standard year-end ceremony. */
  reveal_scenes?: Scene[];

  tags?: string[];
}
