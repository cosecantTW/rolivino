/**
 * EndingResolver — resolves run-end Ending via priority tier + score_formula tie-break.
 * Pure function over (RunState, PlayerProgress, ContentLibrary).
 */

import type { Ending, ScoreFormula } from '../types/ending';
import type { PlayerProgress } from '../types/progress';
import type { RunState } from '../types/runstate';
import { type ConditionContext, evaluateCondition } from './condition';

export type CustomScoreHandler = (
  state: RunState,
  progress: PlayerProgress,
  args: Record<string, unknown> | undefined,
) => number;

export interface EndingContext extends ConditionContext {
  customScoreHandlers?: Record<string, CustomScoreHandler>;
}

/** Compute an ending's score for tie-break within a priority tier. Returns 0 when no formula. */
export function scoreEnding(formula: ScoreFormula | undefined, ctx: EndingContext): number {
  if (!formula) return 0;
  const { state, progress } = ctx;
  let score = formula.base ?? 0;

  if (formula.personality) {
    for (const [axis, weight] of Object.entries(formula.personality)) {
      score += weight * (state.personality_vector[axis] ?? 0);
    }
  }
  if (formula.skills) {
    for (const [skill, weight] of Object.entries(formula.skills)) {
      score += weight * (state.skills[skill] ?? 0);
    }
  }
  if (formula.relationships) {
    for (const [character_id, weight] of Object.entries(formula.relationships)) {
      score += weight * (state.relationships[character_id] ?? 0);
    }
  }
  if (formula.reputations) {
    for (const [circle_id, weight] of Object.entries(formula.reputations)) {
      score += weight * (state.reputations[circle_id] ?? 0);
    }
  }
  if (formula.flag_bonuses) {
    for (const [flag, bonus] of Object.entries(formula.flag_bonuses)) {
      if (state.flags[flag] === true) score += bonus;
    }
  }
  if (formula.custom) {
    const handler = ctx.customScoreHandlers?.[formula.custom.formula_id];
    if (!handler) {
      throw new Error(`Custom score handler not registered: ${formula.custom.formula_id}`);
    }
    score += handler(state, progress, formula.custom.args);
  }
  return score;
}

/**
 * Resolve the ending for a finished run.
 * 1. Filter endings whose trigger evaluates true.
 * 2. Take the highest-priority tier.
 * 3. Within tier, score each and pick the maximum (alphabetical id tie-break).
 * Returns null when no ending matches (caller should fallback to a synthesized "未命名" ending).
 */
export function resolveEnding(ctx: EndingContext): Ending | null {
  const { content } = ctx;
  const eligible: Ending[] = [];
  for (const ending of content.endings.values()) {
    if (evaluateCondition(ending.trigger, ctx)) eligible.push(ending);
  }
  if (eligible.length === 0) return null;

  const maxPriority = Math.max(...eligible.map((e) => e.priority));
  const tier = eligible.filter((e) => e.priority === maxPriority);
  if (tier.length === 1) return tier[0] ?? null;

  const scored = tier.map((e) => ({ e, score: scoreEnding(e.score_formula, ctx) }));
  scored.sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id));
  return scored[0]?.e ?? null;
}
