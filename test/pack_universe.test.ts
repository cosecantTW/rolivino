import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { validateOutDir } from '../src/cli/pack_universe';

const REPO = '/Users/jacobchen/Codes/rolivino';
const CANONICAL = join(REPO, 'content', 'demo');
const SRC = join(REPO, 'fixtures', 'demo_source');

describe('validateOutDir — refuses dangerous paths', () => {
  test('rejects out === src', () => {
    expect(validateOutDir(SRC, SRC, REPO, CANONICAL, 'demo')).toMatch(/equal the source/);
  });

  test('rejects filesystem root', () => {
    const root = parse(REPO).root;
    expect(validateOutDir(root, SRC, REPO, CANONICAL, 'demo')).toMatch(/filesystem root/);
  });

  test('rejects repo root', () => {
    expect(validateOutDir(REPO, SRC, REPO, CANONICAL, 'demo')).toMatch(/repository root/);
  });

  test('rejects ancestor of src', () => {
    const parent = join(REPO, 'fixtures');
    expect(validateOutDir(parent, SRC, REPO, CANONICAL, 'demo')).toMatch(/ancestor/);
  });
});

describe('validateOutDir — allows safe paths', () => {
  test('allows canonical path even if non-existent', () => {
    expect(validateOutDir(CANONICAL, SRC, REPO, CANONICAL, 'demo')).toBeUndefined();
  });

  test('allows non-existent path outside repo', () => {
    const fresh = join(tmpdir(), `rolivino-pack-${Date.now()}`);
    expect(validateOutDir(fresh, SRC, REPO, CANONICAL, 'demo')).toBeUndefined();
  });

  test('allows existing empty dir', () => {
    const empty = mkdtempSync(join(tmpdir(), 'rolivino-pack-empty-'));
    try {
      expect(validateOutDir(empty, SRC, REPO, CANONICAL, 'demo')).toBeUndefined();
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  test('allows existing dir with matching manifest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rolivino-pack-match-'));
    try {
      writeFileSync(
        join(dir, 'manifest.json'),
        JSON.stringify({ id: 'demo', name: 'x', version: '0.1.0' }),
      );
      mkdirSync(join(dir, 'characters'));
      expect(validateOutDir(dir, SRC, REPO, CANONICAL, 'demo')).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('validateOutDir — refuses to overwrite foreign dirs', () => {
  test('rejects non-empty dir without manifest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rolivino-pack-foreign-'));
    try {
      writeFileSync(join(dir, 'some_other_file.txt'), 'hello');
      expect(validateOutDir(dir, SRC, REPO, CANONICAL, 'demo')).toMatch(
        /non-empty.*without manifest/i,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects dir with manifest belonging to a different universe', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rolivino-pack-foreign-id-'));
    try {
      writeFileSync(
        join(dir, 'manifest.json'),
        JSON.stringify({ id: 'other_universe', name: 'x', version: '0.1.0' }),
      );
      expect(validateOutDir(dir, SRC, REPO, CANONICAL, 'demo')).toMatch(
        /does not match universe id/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects path that exists but is a file', () => {
    const file = join(tmpdir(), `rolivino-pack-file-${Date.now()}`);
    writeFileSync(file, 'hi');
    try {
      expect(validateOutDir(file, SRC, REPO, CANONICAL, 'demo')).toMatch(/not a directory/);
    } finally {
      rmSync(file, { force: true });
    }
  });
});
