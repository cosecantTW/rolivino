import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { UniverseManifest } from '../src/schemas';
import type { UniverseManifest as UniverseManifestT } from '../src/types/manifest';

const REPO = resolve(__dirname, '..');

describe('UniverseManifest schema', () => {
  test('accepts a well-formed manifest', () => {
    const valid: UniverseManifestT = {
      id: 'demo',
      name: 'Demo',
      description: 'A demo universe',
      author: 'someone',
      version: '0.1.0',
      schema_version: 1,
      content_version: 1,
      supported_locales: ['zh-TW', 'en'],
      default_locale: 'zh-TW',
      packed_at: Date.now(),
      content_snapshot_hash: 'abc',
    };
    expect(() => UniverseManifest.parse(valid)).not.toThrow();
  });

  test('rejects manifest missing required fields', () => {
    expect(() =>
      // biome-ignore lint/suspicious/noExplicitAny: testing schema failure
      UniverseManifest.parse({ id: 'x' } as any),
    ).toThrow();
  });

  test('accepts LocalizedString object for name + description', () => {
    expect(() =>
      UniverseManifest.parse({
        id: 'demo',
        name: { 'zh-TW': '示範', en: 'Demo' },
        description: { 'zh-TW': '示範宇宙', en: 'A demo universe' },
        version: '0.1.0',
        schema_version: 1,
        content_version: 1,
        supported_locales: ['zh-TW', 'en'],
        default_locale: 'zh-TW',
        packed_at: 0,
        content_snapshot_hash: '',
      }),
    ).not.toThrow();
  });
});

describe('Packed universes round-trip', () => {
  test('content/micro manifest parses cleanly when packed', () => {
    const path = join(REPO, 'content', 'micro', 'manifest.json');
    if (!existsSync(path)) {
      // Skip when content/ not packed in current workspace.
      return;
    }
    const raw = JSON.parse(readFileSync(path, 'utf-8'));
    const parsed = UniverseManifest.parse(raw);
    expect(parsed.id).toBe('micro');
    expect(parsed.supported_locales).toContain('zh-TW');
    expect(parsed.content_snapshot_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
