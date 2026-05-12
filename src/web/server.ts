#!/usr/bin/env bun
/**
 * Dev server — Bun.serve hosting the web client and the universes API.
 *
 * Routes:
 *   GET /                              → web client (HTML import; HMR in dev)
 *   GET /api/universes                 → array of UniverseManifest
 *   GET /api/universes/:id             → { manifest, universe, content (serialized), contentSnapshotHash }
 *   GET /content/:id/*                 → static file under content/<id>/ (asset serving, path-traversal guarded)
 *
 * Universes are picked up from content/<id>/manifest.json. Use `bun run pack:universe` to (re)pack.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { loadContent } from '../engine/content_loader';
import { UniverseManifest as UniverseManifestSchema } from '../schemas';
import type { ContentLibrary } from '../types/content';
import type { UniverseManifest } from '../types/manifest';
import indexHtml from './index.html';

const REPO_ROOT = resolve(import.meta.dir, '..', '..');
const CONTENT_ROOT = join(REPO_ROOT, 'content');

// ---------- helpers ----------

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', ...(init.headers ?? {}) },
  });
}

function notFound(message = 'not found'): Response {
  return jsonResponse({ error: message }, { status: 404 });
}

function badRequest(message: string): Response {
  return jsonResponse({ error: message }, { status: 400 });
}

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

function mimeFor(path: string): string {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

/** Load all manifests under content/<id>/. */
function listManifests(): UniverseManifest[] {
  if (!existsSync(CONTENT_ROOT)) return [];
  const out: UniverseManifest[] = [];
  for (const entry of readdirSync(CONTENT_ROOT)) {
    const dir = join(CONTENT_ROOT, entry);
    if (!statSync(dir).isDirectory()) continue;
    const manifestPath = join(dir, 'manifest.json');
    if (!existsSync(manifestPath)) continue;
    try {
      const raw = JSON.parse(readFileSync(manifestPath, 'utf-8'));
      out.push(UniverseManifestSchema.parse(raw) as UniverseManifest);
    } catch (err) {
      console.warn(`skipping ${entry}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out;
}

/** ContentLibrary uses Map<string, T> — convert to plain Record for JSON transport. */
export function serializeContentForApi(content: ContentLibrary): Record<string, unknown> {
  const m = (x: Map<string, unknown>) => Object.fromEntries(x);
  return {
    events: m(content.events),
    characters: m(content.characters),
    locations: m(content.locations),
    actions: m(content.actions),
    items: m(content.items),
    achievements: m(content.achievements),
    endings: m(content.endings),
    shops: m(content.shops),
  };
}

/** Resolve a relative path under content/<id>/ and reject anything escaping the dir. */
function resolveUniverseFile(universeId: string, rest: string): string | undefined {
  if (!universeId || universeId.includes('/') || universeId.includes('\\') || universeId === '..') {
    return undefined;
  }
  const universeRoot = join(CONTENT_ROOT, universeId);
  if (!existsSync(universeRoot)) return undefined;
  const target = normalize(join(universeRoot, rest));
  if (!target.startsWith(universeRoot + sep) && target !== universeRoot) return undefined;
  if (!existsSync(target)) return undefined;
  const stat = statSync(target);
  if (!stat.isFile()) return undefined;
  return target;
}

// ---------- routes ----------

async function handleApiUniverses(): Promise<Response> {
  return jsonResponse(listManifests());
}

async function handleApiUniverse(id: string): Promise<Response> {
  const dir = join(CONTENT_ROOT, id);
  if (!existsSync(dir)) return notFound(`universe ${id} not found`);
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) return notFound(`manifest for ${id} not found`);

  const manifestRaw = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  const manifest = UniverseManifestSchema.parse(manifestRaw) as UniverseManifest;

  const loaded = await loadContent(dir);
  const errors = loaded.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) {
    return jsonResponse(
      { error: 'content_load_failed', diagnostics: loaded.diagnostics },
      { status: 500 },
    );
  }
  return jsonResponse({
    manifest,
    universe: loaded.universe,
    content: serializeContentForApi(loaded.content),
    contentSnapshotHash: loaded.contentSnapshotHash,
    diagnostics: loaded.diagnostics,
  });
}

async function handleContentFile(id: string, rest: string): Promise<Response> {
  const path = resolveUniverseFile(id, rest);
  if (!path) return notFound();
  const file = Bun.file(path);
  return new Response(file, {
    headers: { 'content-type': mimeFor(path), 'cache-control': 'public, max-age=60' },
  });
}

// ---------- top-level routing ----------

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('method not allowed', { status: 405 });
  }

  if (path === '/api/universes') return handleApiUniverses();
  const universeMatch = path.match(/^\/api\/universes\/([^/]+)$/);
  if (universeMatch) return handleApiUniverse(universeMatch[1] ?? '');

  const fileMatch = path.match(/^\/content\/([^/]+)\/(.*)$/);
  if (fileMatch) return handleContentFile(fileMatch[1] ?? '', fileMatch[2] ?? '');

  return notFound();
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  Bun.serve({
    port,
    routes: {
      '/': indexHtml,
    },
    fetch: handleRequest,
    development: { hmr: true, console: true },
  });
  console.log(`rolivino dev server: http://localhost:${port}`);
  console.log(`  content root: ${CONTENT_ROOT}`);
  for (const m of listManifests()) {
    console.log(`  - ${m.id} v${m.version} (hash ${m.content_snapshot_hash.slice(0, 8)})`);
  }
}

export { badRequest, handleRequest, listManifests, resolveUniverseFile };
