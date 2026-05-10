/**
 * Phase lookup — pure function from turn number to current phase id.
 */

import type { Universe } from '../types/universe';

/** Return the phase id for the given turn. Falls back to default_phase.id when no marker covers it. */
export function getCurrentPhaseId(turn: number, universe: Universe): string {
  const marker = universe.turn.phase_markers.find((m) => turn >= m.from && turn <= m.to);
  return marker?.id ?? universe.turn.default_phase.id;
}
