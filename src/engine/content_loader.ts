/**
 * ContentLoader — loads + validates universe.json + content/* JSON files into typed ContentLibrary.
 * Cross-reference checks happen post-validation to surface lint-friendly diagnostics.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as schemas from '../schemas';
import type { Achievement } from '../types/achievement';
import type { Action } from '../types/action';
import type { Character } from '../types/character';
import type { ContentLibrary } from '../types/content';
import type { Ending } from '../types/ending';
import type { Event } from '../types/event';
import type { Item } from '../types/item';
import type { Location } from '../types/location';
import type { Shop } from '../types/shop';
import type { Universe } from '../types/universe';
import { hashContentSnapshot } from './content_hasher';
import { type LintOptions, lintContent } from './content_lint';

export interface LoadDiagnostic {
  severity: 'error' | 'warning';
  source: string;
  message: string;
}

export interface LoadResult {
  universe: Universe;
  content: ContentLibrary;
  contentSnapshotHash: string;
  diagnostics: LoadDiagnostic[];
}

function isJsonFile(name: string): boolean {
  return name.endsWith('.json');
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

/** Recursively collect all .json files under a directory. Returns empty array if dir doesn't exist. */
function collectJsonFiles(dir: string): string[] {
  let stat: ReturnType<typeof statSync> | undefined;
  try {
    stat = statSync(dir);
  } catch {
    return [];
  }
  if (!stat.isDirectory()) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const s = statSync(full);
    if (s.isDirectory()) out.push(...collectJsonFiles(full));
    else if (s.isFile() && isJsonFile(name)) out.push(full);
  }
  return out;
}

function loadAndValidate<T>(
  dir: string,
  schema: { parse: (raw: unknown) => T },
  diagnostics: LoadDiagnostic[],
): Map<string, T> {
  const files = collectJsonFiles(dir);
  const map = new Map<string, T>();
  for (const file of files) {
    try {
      const raw = readJson(file);
      const parsed = schema.parse(raw);
      const id = (parsed as { id?: string }).id;
      if (!id) {
        diagnostics.push({ severity: 'error', source: file, message: 'missing id' });
        continue;
      }
      if (map.has(id)) {
        diagnostics.push({ severity: 'error', source: file, message: `duplicate id: ${id}` });
        continue;
      }
      map.set(id, parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      diagnostics.push({ severity: 'error', source: file, message });
    }
  }
  return map;
}

/**
 * Load and validate a content tree rooted at `contentDir`.
 * Expected layout:
 *   contentDir/universe.json
 *   contentDir/characters/*.json
 *   contentDir/locations/*.json
 *   contentDir/actions/*.json
 *   contentDir/events/*.json
 *   contentDir/items/*.json
 *   contentDir/achievements/*.json
 *   contentDir/endings/*.json
 *   contentDir/shops/*.json
 */
export interface LoadOptions {
  /** Run deep content lint after basic load. Default true. */
  deepLint?: boolean;
  /** Forwarded to lintContent. */
  lint?: LintOptions;
}

export async function loadContent(
  contentDir: string,
  options: LoadOptions = {},
): Promise<LoadResult> {
  const diagnostics: LoadDiagnostic[] = [];

  // Universe (singleton)
  const universePath = join(contentDir, 'universe.json');
  let universe: Universe;
  try {
    universe = schemas.Universe.parse(readJson(universePath)) as Universe;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to load universe.json: ${message}`);
  }

  const characters = loadAndValidate<Character>(
    join(contentDir, 'characters'),
    schemas.Character as unknown as { parse: (raw: unknown) => Character },
    diagnostics,
  );
  const locations = loadAndValidate<Location>(
    join(contentDir, 'locations'),
    schemas.Location as unknown as { parse: (raw: unknown) => Location },
    diagnostics,
  );
  const actions = loadAndValidate<Action>(
    join(contentDir, 'actions'),
    schemas.Action as unknown as { parse: (raw: unknown) => Action },
    diagnostics,
  );
  const events = loadAndValidate<Event>(
    join(contentDir, 'events'),
    schemas.Event as unknown as { parse: (raw: unknown) => Event },
    diagnostics,
  );
  const items = loadAndValidate<Item>(
    join(contentDir, 'items'),
    schemas.Item as unknown as { parse: (raw: unknown) => Item },
    diagnostics,
  );
  const achievements = loadAndValidate<Achievement>(
    join(contentDir, 'achievements'),
    schemas.Achievement as unknown as { parse: (raw: unknown) => Achievement },
    diagnostics,
  );
  const endings = loadAndValidate<Ending>(
    join(contentDir, 'endings'),
    schemas.Ending as unknown as { parse: (raw: unknown) => Ending },
    diagnostics,
  );
  const shops = loadAndValidate<Shop>(
    join(contentDir, 'shops'),
    schemas.Shop as unknown as { parse: (raw: unknown) => Shop },
    diagnostics,
  );

  const content: ContentLibrary = {
    events,
    characters,
    locations,
    actions,
    items,
    achievements,
    endings,
    shops,
  };

  // Cross-reference checks
  crossRefCheck(universe, content, diagnostics);

  // Deep lint (recursive id refs, gating rules, naming, shop checks, optional asset checks).
  if (options.deepLint !== false) {
    diagnostics.push(...lintContent(universe, content, options.lint ?? {}));
  }

  const contentSnapshotHash = await hashContentSnapshot(universe, content);
  return { universe, content, contentSnapshotHash, diagnostics };
}

/** Verify that ID references across content resolve. Surfaces missing refs as errors. */
function crossRefCheck(
  universe: Universe,
  content: ContentLibrary,
  diagnostics: LoadDiagnostic[],
): void {
  const characterIds = new Set(content.characters.keys());
  const locationIds = new Set(content.locations.keys());
  const actionIds = new Set(content.actions.keys());
  const itemIds = new Set(content.items.keys());
  const eventIds = new Set(content.events.keys());
  const achievementIds = new Set(content.achievements.keys());
  const shopIds = new Set(content.shops.keys());

  // starting_location
  if (!locationIds.has(universe.starting_location_id)) {
    diagnostics.push({
      severity: 'error',
      source: 'universe.json',
      message: `starting_location_id "${universe.starting_location_id}" not found`,
    });
  }

  // Locations -> actions + shops
  for (const loc of content.locations.values()) {
    for (const aid of loc.available_action_ids) {
      if (!actionIds.has(aid)) {
        diagnostics.push({
          severity: 'error',
          source: `locations/${loc.id}.json`,
          message: `available_action_ids references unknown action "${aid}"`,
        });
      }
    }
    for (const conn of loc.connections ?? []) {
      if (!locationIds.has(conn.to_location_id)) {
        diagnostics.push({
          severity: 'error',
          source: `locations/${loc.id}.json`,
          message: `connections references unknown location "${conn.to_location_id}"`,
        });
      }
    }
    if (loc.shop_id && !shopIds.has(loc.shop_id)) {
      diagnostics.push({
        severity: 'error',
        source: `locations/${loc.id}.json`,
        message: `shop_id "${loc.shop_id}" not found`,
      });
    }
  }

  // Shops -> items
  for (const shop of content.shops.values()) {
    for (const listing of shop.listings) {
      if (!itemIds.has(listing.item_id)) {
        diagnostics.push({
          severity: 'error',
          source: `shops/${shop.id}.json`,
          message: `listing references unknown item "${listing.item_id}"`,
        });
      }
    }
  }

  // Events -> branch_to_event_id
  for (const ev of content.events.values()) {
    for (const ch of ev.choices ?? []) {
      if (ch.branch_to_event_id && !eventIds.has(ch.branch_to_event_id)) {
        diagnostics.push({
          severity: 'error',
          source: `events/${ev.id}.json`,
          message: `branch_to_event_id "${ch.branch_to_event_id}" not found`,
        });
      }
    }
  }

  // Protagonist coverage check (at least one is_protagonist character)
  const protagonists = Array.from(content.characters.values()).filter((c) => c.is_protagonist);
  if (protagonists.length === 0) {
    diagnostics.push({
      severity: 'error',
      source: 'characters/',
      message: 'no characters with is_protagonist=true',
    });
  }

  // Endings: warn if no fallback (lowest priority + always-true trigger)
  if (content.endings.size === 0) {
    diagnostics.push({
      severity: 'warning',
      source: 'endings/',
      message: 'no endings defined; runs cannot resolve to a named ending',
    });
  }

  // Suppress unused var TS warnings
  void characterIds;
  void achievementIds;
}
