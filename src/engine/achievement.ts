/**
 * AchievementChecker — finds achievements newly unlocked by current state.
 * Returns the list; reducer applies rewards and PlayerProgress mutations.
 */

import type { Achievement } from '../types/achievement';
import { type ConditionContext, evaluateCondition } from './condition';

/** Return achievements not yet in PlayerProgress.unlocked_achievements whose unlock_conditions pass. */
export function checkAchievements(ctx: ConditionContext): Achievement[] {
  const { progress, content } = ctx;
  const unlocked = new Set(progress.unlocked_achievements);
  const newly: Achievement[] = [];
  for (const ach of content.achievements.values()) {
    if (unlocked.has(ach.id)) continue;
    if (evaluateCondition(ach.unlock_conditions, ctx)) newly.push(ach);
  }
  return newly;
}
