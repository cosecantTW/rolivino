/**
 * Content snapshot hashing — deterministic SHA-256 of canonical (Universe + ContentLibrary) JSON.
 * Used to anchor RunState/RunHistoryEntry to a specific content+universe version for replay validation.
 */

import type { ContentLibrary } from '../types/content';
import type { Universe } from '../types/universe';

/** Serialize a Map<string, T> as a sorted-key plain object for canonicalization. */
function mapToObject<T>(m: Map<string, T>): Record<string, T> {
  return Object.fromEntries(m);
}

/** Serialize ContentLibrary into a plain object suitable for canonical JSON hashing. */
function serializeContent(content: ContentLibrary): unknown {
  return {
    events: mapToObject(content.events),
    characters: mapToObject(content.characters),
    locations: mapToObject(content.locations),
    actions: mapToObject(content.actions),
    items: mapToObject(content.items),
    achievements: mapToObject(content.achievements),
    endings: mapToObject(content.endings),
    shops: mapToObject(content.shops),
  };
}

/** Canonical JSON: sorted keys, no whitespace, JSON.stringify on primitives. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`);
  return `{${entries.join(',')}}`;
}

/**
 * Compute SHA-256 hex digest of canonical (Universe + ContentLibrary) serialization.
 * Universe is included so changes to turn count, phases, resources, personality, themes,
 * starting_location, setup steps, or constants invalidate replay snapshots.
 */
export async function hashContentSnapshot(
  universe: Universe,
  content: ContentLibrary,
): Promise<string> {
  const canonical = canonicalize({ universe, content: serializeContent(content) });
  return await sha256Hex(canonical);
}

/** Compute SHA-256 hex digest of a string via Web Crypto. */
export async function sha256Hex(input: string): Promise<string> {
  const buffer = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
