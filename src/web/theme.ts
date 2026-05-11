/**
 * Theme application — projects universe.themes[id].tokens and universe.ui_layout onto
 * document.documentElement as CSS custom properties (--rolivino-<token>). Layout knobs
 * map to:
 *   --rolivino-dialog-position    ('bottom' | 'right')
 *   --rolivino-portrait-anchor    ('left' | 'center' | 'right')
 *   --rolivino-portrait-scale     numeric
 *   --rolivino-font-body          font-family override
 *   --rolivino-font-heading       font-family override
 * Custom CSS is injected into a managed <style id="rolivino-custom-css"> tag.
 */

import type { Universe } from '../types/universe';

const CUSTOM_CSS_ID = 'rolivino-custom-css';

/** Apply tokens of a given theme id (falls back to 'default' if missing). */
export function applyTheme(universe: Universe | undefined, themeId = 'default'): void {
  if (typeof document === 'undefined') return;
  if (!universe) {
    clearTheme();
    return;
  }
  const root = document.documentElement;

  const theme = universe.themes[themeId] ?? universe.themes.default;
  if (theme) {
    for (const [k, v] of Object.entries(theme.tokens)) {
      root.style.setProperty(`--rolivino-${k}`, v);
    }
  }

  const layout = universe.ui_layout;
  if (layout) {
    if (layout.dialog_box_position)
      root.style.setProperty('--rolivino-dialog-position', layout.dialog_box_position);
    if (layout.portrait_anchor)
      root.style.setProperty('--rolivino-portrait-anchor', layout.portrait_anchor);
    if (layout.portrait_scale !== undefined)
      root.style.setProperty('--rolivino-portrait-scale', String(layout.portrait_scale));
    if (layout.font_body) root.style.setProperty('--rolivino-font-body', layout.font_body);
    if (layout.font_heading) root.style.setProperty('--rolivino-font-heading', layout.font_heading);

    const existing = document.getElementById(CUSTOM_CSS_ID);
    if (layout.custom_css) {
      const tag = existing ?? document.createElement('style');
      tag.id = CUSTOM_CSS_ID;
      tag.textContent = layout.custom_css;
      if (!existing) document.head.appendChild(tag);
    } else if (existing) {
      existing.remove();
    }
  }
}

/** Remove all rolivino theme tokens previously set on :root + custom_css tag. */
export function clearTheme(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (let i = root.style.length - 1; i >= 0; i--) {
    const name = root.style.item(i);
    if (name.startsWith('--rolivino-')) root.style.removeProperty(name);
  }
  document.getElementById(CUSTOM_CSS_ID)?.remove();
}
