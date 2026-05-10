/**
 * ThemeResolver — selects the next run's theme based on the just-finished ending.
 * Players may lock a theme via PlayerProgress.locked_theme_id; that overrides ending-driven choice.
 */

import type { ContentLibrary } from '../types/content';
import type { PlayerProgress } from '../types/progress';
import type { Universe } from '../types/universe';

/**
 * Resolve theme id for the next run.
 * Order: locked theme > ending.trajectory_id > 'default'.
 * Returns 'default' if requested theme is not in universe.themes.
 */
export function resolveTheme(
  endingId: string | null,
  ctx: { universe: Universe; content: ContentLibrary; progress: PlayerProgress },
): string {
  const { universe, content, progress } = ctx;

  if (progress.locked_theme_id && universe.themes[progress.locked_theme_id]) {
    return progress.locked_theme_id;
  }

  if (endingId) {
    const ending = content.endings.get(endingId);
    if (ending?.trajectory_id && universe.themes[ending.trajectory_id]) {
      return ending.trajectory_id;
    }
  }

  return 'default';
}
