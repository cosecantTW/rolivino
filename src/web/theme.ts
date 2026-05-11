/**
 * Theme application — projects universe.themes[id].tokens onto document.documentElement
 * as CSS custom properties (--rolivino-<token>). All UI components consume only these vars.
 */

import type { Universe } from '../types/universe';

/** Apply tokens of a given theme id (falls back to 'default' if missing). */
export function applyTheme(universe: Universe | undefined, themeId = 'default'): void {
  if (typeof document === 'undefined') return;
  if (!universe) return clearTheme();
  const theme = universe.themes[themeId] ?? universe.themes.default;
  if (!theme) return;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.tokens)) {
    root.style.setProperty(`--rolivino-${k}`, v);
  }
}

/** Remove all rolivino theme tokens previously set on :root. */
export function clearTheme(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (let i = root.style.length - 1; i >= 0; i--) {
    const name = root.style.item(i);
    if (name.startsWith('--rolivino-')) root.style.removeProperty(name);
  }
}
