import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { handleRequest, serializeContentForApi } from '../src/web/server';
import type { ContentLibrary } from '../src/types/content';

const REPO = resolve(__dirname, '..');
const HAS_MICRO = existsSync(join(REPO, 'content', 'micro', 'manifest.json'));

describe('serializeContentForApi', () => {
  test('converts Maps to plain objects', () => {
    const lib: ContentLibrary = {
      events: new Map(),
      characters: new Map(),
      locations: new Map(),
      actions: new Map(),
      items: new Map(),
      achievements: new Map(),
      endings: new Map(),
      shops: new Map(),
    };
    // biome-ignore lint/suspicious/noExplicitAny: test stub
    lib.events.set('a', { id: 'a' } as any);

    const out = serializeContentForApi(lib);
    expect(out).toHaveProperty('events');
    expect((out.events as Record<string, unknown>).a).toBeDefined();
  });
});

describe('GET /api/universes', () => {
  test('returns array (possibly empty)', async () => {
    const res = await handleRequest(new Request('http://test/api/universes'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  test.if(HAS_MICRO)('includes micro manifest when packed', async () => {
    const res = await handleRequest(new Request('http://test/api/universes'));
    const body = (await res.json()) as Array<{ id: string }>;
    expect(body.some((m) => m.id === 'micro')).toBe(true);
  });
});

describe('GET /api/universes/:id', () => {
  test.if(HAS_MICRO)('returns manifest + universe + content', async () => {
    const res = await handleRequest(new Request('http://test/api/universes/micro'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      manifest: { id: string };
      universe: { id: string };
      content: { actions: Record<string, unknown> };
      contentSnapshotHash: string;
    };
    expect(body.manifest.id).toBe('micro');
    expect(body.universe.id).toBe('micro');
    expect(body.content.actions).toBeDefined();
    expect(body.contentSnapshotHash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('unknown universe returns 404', async () => {
    const res = await handleRequest(new Request('http://test/api/universes/does_not_exist'));
    expect(res.status).toBe(404);
  });
});

describe('GET /content/:id/* (asset serving)', () => {
  test.if(HAS_MICRO)('serves universe.json from packed micro', async () => {
    const res = await handleRequest(new Request('http://test/content/micro/universe.json'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: string };
    expect(body.id).toBe('micro');
  });

  test('rejects path traversal attempts', async () => {
    const res = await handleRequest(
      new Request('http://test/content/micro/..%2F..%2Fpackage.json'),
    );
    expect(res.status).toBe(404);
  });

  test('rejects unknown file', async () => {
    const res = await handleRequest(
      new Request('http://test/content/micro/nonexistent.png'),
    );
    expect(res.status).toBe(404);
  });
});

describe('unknown route', () => {
  test('returns 404', async () => {
    const res = await handleRequest(new Request('http://test/whatever'));
    expect(res.status).toBe(404);
  });
});

describe('method guard', () => {
  test('non-GET methods are rejected', async () => {
    const res = await handleRequest(
      new Request('http://test/api/universes', { method: 'POST' }),
    );
    expect(res.status).toBe(405);
  });
});
