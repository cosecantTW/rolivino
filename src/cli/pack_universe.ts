#!/usr/bin/env bun
/**
 * Pack a source content tree into a versioned universe package under `content/<id>/`.
 *
 * Usage:
 *   bun src/cli/pack_universe.ts <src-dir> [--out <dir>] [--version v] [--author name]
 *                                          [--default-locale loc] [--supported-locales a,b,c]
 *
 * The pack step:
 *   1. Loads + lints content via existing loader (deepLint=true; errors block).
 *   2. Computes content_snapshot_hash (universe + content).
 *   3. Stages files into a sibling temp directory, then atomically renames into outDir.
 *   4. Refuses to overwrite a directory that is not the canonical content/<id>/ path
 *      and does not contain a matching manifest.json. --out cannot equal the source,
 *      filesystem root, the repo root, or any ancestor of the source.
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import { loadContent } from '../engine/content_loader';
import type { UniverseManifest } from '../types/manifest';

interface CliOptions {
  src: string;
  out?: string;
  version: string;
  author?: string;
  defaultLocale: string;
  supportedLocales: string[];
}

function parseArgs(argv: string[]): CliOptions {
  const args = argv.slice(2);
  const src = args[0];
  if (!src || src.startsWith('--')) {
    console.error(
      'Usage: bun src/cli/pack_universe.ts <src-dir> [--out <dir>] [--version v] [--author name] [--default-locale loc] [--supported-locales a,b,c]',
    );
    process.exit(2);
  }
  let out: string | undefined;
  let version = '0.1.0';
  let author: string | undefined;
  let defaultLocale = 'zh-TW';
  let supportedLocales = ['zh-TW', 'en'];
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    const v = args[i + 1];
    if (!a) continue;
    if (a === '--out') {
      out = v;
      i++;
    } else if (a === '--version') {
      version = v ?? version;
      i++;
    } else if (a === '--author') {
      author = v;
      i++;
    } else if (a === '--default-locale') {
      defaultLocale = v ?? defaultLocale;
      i++;
    } else if (a === '--supported-locales') {
      supportedLocales = (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      i++;
    } else {
      console.error(`Unknown flag: ${a}`);
      process.exit(2);
    }
  }
  return { src, out, version, author, defaultLocale, supportedLocales };
}

const CONTENT_SUBDIRS = [
  'characters',
  'locations',
  'actions',
  'events',
  'items',
  'achievements',
  'endings',
  'shops',
];

function abort(reason: string): never {
  console.error(`\nPack aborted: ${reason}`);
  process.exit(1);
}

/**
 * Pure validation that returns an error reason or undefined when the chosen
 * outDir is safe to wipe + recreate. Centralised so tests can cover each rule.
 *
 * Allowed when:
 *   - outDir is the canonical content/<universeId>/ path under repoRoot, OR
 *   - outDir does not exist, OR
 *   - outDir is an existing directory whose manifest.json references the same universe id.
 *
 * Refuses when:
 *   - outDir === srcAbs (source and destination collide)
 *   - outDir is filesystem root
 *   - outDir is the repo root itself
 *   - srcAbs is contained within outDir (ancestor) — would wipe the source
 *   - outDir exists but is a non-empty directory without a matching manifest
 */
export function validateOutDir(
  outDir: string,
  srcAbs: string,
  repoRoot: string,
  canonicalOut: string,
  universeId: string,
): string | undefined {
  if (outDir === srcAbs) return '--out cannot equal the source directory.';
  if (outDir === parse(outDir).root) return '--out cannot be the filesystem root.';
  if (outDir === repoRoot) return '--out cannot be the repository root.';
  if (srcAbs === outDir || srcAbs.startsWith(outDir + sep)) {
    return '--out cannot be an ancestor of the source directory.';
  }

  if (outDir === canonicalOut) return undefined;
  if (!existsSync(outDir)) return undefined;

  const stat = statSync(outDir);
  if (!stat.isDirectory()) return `--out ${outDir} exists but is not a directory.`;

  const entries = readdirSync(outDir);
  if (entries.length === 0) return undefined;

  const manifestPath = join(outDir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    return `--out ${outDir} is a non-empty directory without manifest.json; refusing to overwrite.`;
  }
  try {
    const raw = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    if (typeof raw?.id !== 'string' || raw.id !== universeId) {
      return `--out ${outDir} manifest.id="${raw?.id ?? '?'}" does not match universe id "${universeId}"; refusing to overwrite.`;
    }
  } catch (err) {
    return `--out ${outDir} manifest is unreadable: ${err instanceof Error ? err.message : err}`;
  }
  return undefined;
}

function ensureSafeOutDir(
  outDir: string,
  srcAbs: string,
  repoRoot: string,
  canonicalOut: string,
  universeId: string,
): void {
  const err = validateOutDir(outDir, srcAbs, repoRoot, canonicalOut, universeId);
  if (err) abort(err);
}

async function main() {
  const opts = parseArgs(process.argv);
  const srcAbs = resolve(opts.src);

  console.log(`Packing ${srcAbs}…`);
  const loaded = await loadContent(srcAbs);
  const errors = loaded.diagnostics.filter((d) => d.severity === 'error');
  const warnings = loaded.diagnostics.filter((d) => d.severity === 'warning');
  for (const w of warnings) console.warn(`! ${w.source}: ${w.message}`);
  for (const e of errors) console.error(`✗ ${e.source}: ${e.message}`);
  if (errors.length > 0) {
    abort(`${errors.length} lint error(s).`);
  }

  const id = loaded.universe.id;
  const repoRoot = resolve(import.meta.dir, '..', '..');
  const canonicalOut = join(repoRoot, 'content', id);
  const outDir = opts.out ? resolve(opts.out) : canonicalOut;

  ensureSafeOutDir(outDir, srcAbs, repoRoot, canonicalOut, id);

  // Stage into a sibling temp dir so a mid-pack failure cannot leave outDir destroyed.
  const tempDir = `${outDir}.tmp.${process.pid}.${Date.now()}`;
  if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });

  try {
    cpSync(join(srcAbs, 'universe.json'), join(tempDir, 'universe.json'));

    for (const sub of CONTENT_SUBDIRS) {
      const subSrc = join(srcAbs, sub);
      if (existsSync(subSrc) && statSync(subSrc).isDirectory()) {
        cpSync(subSrc, join(tempDir, sub), { recursive: true });
      }
    }

    const assetsSrc = join(srcAbs, 'assets');
    if (existsSync(assetsSrc) && statSync(assetsSrc).isDirectory()) {
      cpSync(assetsSrc, join(tempDir, 'assets'), { recursive: true });
    }

    const manifest: UniverseManifest = {
      id,
      name: loaded.universe.name,
      description: loaded.universe.description,
      author: opts.author,
      version: opts.version,
      schema_version: loaded.universe.schema_version,
      content_version: loaded.universe.content_version,
      supported_locales: opts.supportedLocales,
      default_locale: opts.defaultLocale,
      packed_at: Date.now(),
      content_snapshot_hash: loaded.contentSnapshotHash,
    };
    writeFileSync(join(tempDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    // Sanity-parse before swap.
    JSON.parse(readFileSync(join(tempDir, 'manifest.json'), 'utf-8'));

    // Atomic swap: ensure parent dir exists, remove prior outDir, rename temp.
    mkdirSync(dirname(outDir), { recursive: true });
    if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
    renameSync(tempDir, outDir);
  } catch (err) {
    if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
    throw err;
  }

  console.log(`✓ Packed ${id} v${opts.version} → ${outDir}`);
  console.log(`  hash: ${loaded.contentSnapshotHash}`);
  console.log(`  locales: ${opts.supportedLocales.join(', ')} (default ${opts.defaultLocale})`);
  if (warnings.length > 0) {
    console.log(`  warnings: ${warnings.length}`);
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
