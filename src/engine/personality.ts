/**
 * Personality blend — asymmetric resistance formula for personality_impact.
 * Cached vector (no history); extremes are sticky by design.
 *
 * For axis A on impact i with current value v:
 *   extremity   = (|v| / 100) ^ 2                  (0..1, squared for emphasis at extremes)
 *   is_along    = sign(i) === sign(v) || v === 0
 *   alpha       = 1 - (along ? r_along : r_against) * extremity
 *   v_new       = clamp(v + alpha * i, -100, 100)
 */

import type { Universe } from '../types/universe';

/** Apply a single signed impact to a current axis value using the asymmetric blend formula. */
export function blendPersonality(
  current: number,
  impact: number,
  resistanceAlong: number,
  resistanceAgainst: number,
): number {
  if (impact === 0) return current;
  const extremity = (Math.abs(current) / 100) ** 2;
  const isAlong = current === 0 || Math.sign(impact) === Math.sign(current);
  const resistance = isAlong ? resistanceAlong : resistanceAgainst;
  const alpha = 1 - resistance * extremity;
  const next = current + alpha * impact;
  return Math.max(-100, Math.min(100, next));
}

/** Apply a personality impact to the cached vector and return a new vector. Pure. */
export function applyPersonalityImpact(
  vector: Record<string, number>,
  axisId: string,
  amount: number,
  universe: Universe,
): Record<string, number> {
  const current = vector[axisId] ?? 0;
  const next = blendPersonality(
    current,
    amount,
    universe.constants.personality_resistance_along,
    universe.constants.personality_resistance_against,
  );
  return { ...vector, [axisId]: next };
}
