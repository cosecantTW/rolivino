/**
 * Resource bar coloring — prefers ResourceType.color, falls back to an id-keyed
 * palette for common conventions (hp/stamina/mana/etc.), and finally to the
 * universe accent. The returned string is a CSS background value (gradient).
 */

import type { ResourceType } from '../../../types/universe';

const FALLBACK_PALETTE: Record<string, string> = {
  hp: '#ef4444',
  health: '#ef4444',
  life: '#ef4444',
  stamina: '#22c55e',
  energy: '#22c55e',
  mana: '#3b82f6',
  mp: '#3b82f6',
  time: '#f59e0b',
  daylight: '#f59e0b',
  ap: '#f59e0b',
  coin: '#eab308',
  coins: '#eab308',
  money: '#eab308',
  gold: '#eab308',
};

/** Lighten a hex color by mixing with white for the gradient highlight. */
function lighten(hex: string, amount = 0.35): string {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m?.[1]) return hex;
  const num = Number.parseInt(m[1], 16);
  const r = Math.min(255, Math.round(((num >> 16) & 0xff) + 255 * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 0xff) + 255 * amount));
  const b = Math.min(255, Math.round((num & 0xff) + 255 * amount));
  return `rgb(${r}, ${g}, ${b})`;
}

export function resourceBarColor(r: ResourceType): string {
  const base = r.color ?? FALLBACK_PALETTE[r.id.toLowerCase()] ?? 'var(--rolivino-color-accent)';
  // If it's a hex we can derive a brighter stop; otherwise fall back to flat.
  if (typeof base === 'string' && /^#?[0-9a-f]{6}$/i.test(base)) {
    return `linear-gradient(90deg, ${base}, ${lighten(base)})`;
  }
  return base;
}
