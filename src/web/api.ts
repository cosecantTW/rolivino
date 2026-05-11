/**
 * Frontend API client — typed fetchers for /api/universes endpoints + ContentLibrary rebuild.
 */

import type { ContentLibrary } from '../types/content';
import type { UniverseManifest } from '../types/manifest';
import type { Universe } from '../types/universe';

export interface UniverseBundle {
  manifest: UniverseManifest;
  universe: Universe;
  content: ContentLibrary;
  contentSnapshotHash: string;
}

interface RawUniverseResponse {
  manifest: UniverseManifest;
  universe: Universe;
  // biome-ignore lint/suspicious/noExplicitAny: server returns plain objects
  content: Record<string, Record<string, any>>;
  contentSnapshotHash: string;
}

function toMap<T>(obj: Record<string, T>): Map<string, T> {
  return new Map(Object.entries(obj));
}

function deserializeContent(raw: RawUniverseResponse['content']): ContentLibrary {
  return {
    events: toMap(raw.events ?? {}),
    characters: toMap(raw.characters ?? {}),
    locations: toMap(raw.locations ?? {}),
    actions: toMap(raw.actions ?? {}),
    items: toMap(raw.items ?? {}),
    achievements: toMap(raw.achievements ?? {}),
    endings: toMap(raw.endings ?? {}),
    shops: toMap(raw.shops ?? {}),
  };
}

export async function fetchUniverses(): Promise<UniverseManifest[]> {
  const res = await fetch('/api/universes');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchUniverse(id: string): Promise<UniverseBundle> {
  const res = await fetch(`/api/universes/${encodeURIComponent(id)}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  const raw = (await res.json()) as RawUniverseResponse;
  return {
    manifest: raw.manifest,
    universe: raw.universe,
    content: deserializeContent(raw.content),
    contentSnapshotHash: raw.contentSnapshotHash,
  };
}

/** Build a URL for an asset file under the universe's content tree. */
export function assetUrl(universeId: string, relPath: string): string {
  const safe = relPath.split('/').map(encodeURIComponent).join('/');
  return `/content/${encodeURIComponent(universeId)}/${safe}`;
}
