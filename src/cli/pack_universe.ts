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
 *   3. Copies universe.json, all content/* subdirs, and assets/ to content/<id>/.
 *   4. Writes manifest.json with version, locales, hash, packed_at.
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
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
    console.error(`\nPack aborted: ${errors.length} lint error(s).`);
    process.exit(1);
  }

  const id = loaded.universe.id;
  const repoRoot = resolve(__dirname, '..', '..');
  const outDir = opts.out ? resolve(opts.out) : join(repoRoot, 'content', id);

  // Wipe and recreate target.
  if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  // Copy universe.json + each content subdir + assets/ if present.
  const universeSrc = join(srcAbs, 'universe.json');
  cpSync(universeSrc, join(outDir, 'universe.json'));

  for (const sub of CONTENT_SUBDIRS) {
    const subSrc = join(srcAbs, sub);
    if (existsSync(subSrc) && statSync(subSrc).isDirectory()) {
      cpSync(subSrc, join(outDir, sub), { recursive: true });
    }
  }

  const assetsSrc = join(srcAbs, 'assets');
  if (existsSync(assetsSrc) && statSync(assetsSrc).isDirectory()) {
    cpSync(assetsSrc, join(outDir, 'assets'), { recursive: true });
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
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`✓ Packed ${id} v${opts.version} → ${outDir}`);
  console.log(`  hash: ${loaded.contentSnapshotHash}`);
  console.log(`  locales: ${opts.supportedLocales.join(', ')} (default ${opts.defaultLocale})`);
  if (warnings.length > 0) {
    console.log(`  warnings: ${warnings.length}`);
  }

  // Verify manifest round-trip parse for sanity.
  try {
    JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf-8'));
  } catch (err) {
    console.error('manifest re-read failed:', err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
