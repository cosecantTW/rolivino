import { describe, expect, test } from 'bun:test';
import { canonicalize, hashContentSnapshot, sha256Hex } from '../src/engine/content_hasher';
import type { ContentLibrary } from '../src/types/content';
import type { Universe } from '../src/types/universe';

describe('canonicalize', () => {
  test('primitives', () => {
    expect(canonicalize(null)).toBe('null');
    expect(canonicalize(42)).toBe('42');
    expect(canonicalize('hello')).toBe('"hello"');
    expect(canonicalize(true)).toBe('true');
  });

  test('arrays preserve order', () => {
    expect(canonicalize([3, 1, 2])).toBe('[3,1,2]');
  });

  test('objects sort keys', () => {
    expect(canonicalize({ b: 1, a: 2, c: 3 })).toBe('{"a":2,"b":1,"c":3}');
  });

  test('different key insertion order produces same canonical form', () => {
    const a = canonicalize({ x: 1, y: 2 });
    const b = canonicalize({ y: 2, x: 1 });
    expect(a).toBe(b);
  });

  test('nested objects recurse', () => {
    expect(canonicalize({ b: { z: 1, a: 2 }, a: 1 })).toBe('{"a":1,"b":{"a":2,"z":1}}');
  });
});

describe('sha256Hex', () => {
  test('empty string has known hash', async () => {
    const h = await sha256Hex('');
    expect(h).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  test('"abc" has known hash', async () => {
    const h = await sha256Hex('abc');
    expect(h).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  test('same input produces same hash', async () => {
    const h1 = await sha256Hex('rolivino');
    const h2 = await sha256Hex('rolivino');
    expect(h1).toBe(h2);
  });

  test('different inputs produce different hashes', async () => {
    const h1 = await sha256Hex('a');
    const h2 = await sha256Hex('b');
    expect(h1).not.toBe(h2);
  });
});

describe('hashContentSnapshot', () => {
  function emptyLibrary(): ContentLibrary {
    return {
      events: new Map(),
      characters: new Map(),
      locations: new Map(),
      actions: new Map(),
      items: new Map(),
      achievements: new Map(),
      endings: new Map(),
      shops: new Map(),
    };
  }

  function minimalUniverse(): Universe {
    return {
      id: 'test',
      name: 'Test',
      description: '',
      schema_version: 1,
      content_version: 1,
      turn: {
        unit_label: 'day',
        total_turns: 3,
        default_phase: { id: 'g', name: 'General' },
        phase_markers: [],
      },
      personality_dimensions: [],
      skill_types: [],
      reputation_circles: [],
      resource_types: [],
      constants: {
        personality_resistance_along: 0.7,
        personality_resistance_against: 0.95,
      },
      pre_run_setup_steps: [],
      starting_location_id: 'start',
      descriptors: { skill: [], relationship: [], reputation: [] },
      themes: { default: { id: 'default', display_name: 'Default', tokens: {} } },
    };
  }

  test('empty snapshot has stable hash', async () => {
    const h1 = await hashContentSnapshot(minimalUniverse(), emptyLibrary());
    const h2 = await hashContentSnapshot(minimalUniverse(), emptyLibrary());
    expect(h1).toBe(h2);
  });

  test('insertion order does not affect hash', async () => {
    const lib1 = emptyLibrary();
    const lib2 = emptyLibrary();

    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib1.events.set('a', { id: 'a' } as any);
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib1.events.set('b', { id: 'b' } as any);
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib2.events.set('b', { id: 'b' } as any);
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib2.events.set('a', { id: 'a' } as any);

    const h1 = await hashContentSnapshot(minimalUniverse(), lib1);
    const h2 = await hashContentSnapshot(minimalUniverse(), lib2);
    expect(h1).toBe(h2);
  });

  test('different content produces different hash', async () => {
    const lib1 = emptyLibrary();
    const lib2 = emptyLibrary();

    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib1.events.set('a', { id: 'a' } as any);
    // biome-ignore lint/suspicious/noExplicitAny: test fixture
    lib2.events.set('b', { id: 'b' } as any);

    const h1 = await hashContentSnapshot(minimalUniverse(), lib1);
    const h2 = await hashContentSnapshot(minimalUniverse(), lib2);
    expect(h1).not.toBe(h2);
  });

  test('different universe produces different hash even with same content', async () => {
    const u1 = minimalUniverse();
    const u2 = { ...minimalUniverse(), turn: { ...minimalUniverse().turn, total_turns: 5 } };
    const lib = emptyLibrary();

    const h1 = await hashContentSnapshot(u1, lib);
    const h2 = await hashContentSnapshot(u2, lib);
    expect(h1).not.toBe(h2);
  });

  test('changing starting_location_id changes hash', async () => {
    const u1 = minimalUniverse();
    const u2 = { ...minimalUniverse(), starting_location_id: 'other' };
    const lib = emptyLibrary();

    const h1 = await hashContentSnapshot(u1, lib);
    const h2 = await hashContentSnapshot(u2, lib);
    expect(h1).not.toBe(h2);
  });
});
