#!/usr/bin/env bun
/**
 * Content lint CLI — `bun run lint:content -- <content-dir>`.
 * Loads + validates universe + content tree; reports diagnostics; exits 0 (clean) / 1 (errors).
 */

import { loadContent } from '../engine/content_loader';

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: bun run lint:content -- <content-dir>');
    process.exit(2);
  }

  let result: Awaited<ReturnType<typeof loadContent>>;
  try {
    result = await loadContent(dir);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`✗ Failed to load content: ${message}`);
    process.exit(1);
  }

  const errors = result.diagnostics.filter((d) => d.severity === 'error');
  const warnings = result.diagnostics.filter((d) => d.severity === 'warning');

  if (result.diagnostics.length === 0) {
    console.log(`✓ Content lint passed`);
    console.log(`  universe: ${result.universe.id}`);
    console.log(`  characters: ${result.content.characters.size}`);
    console.log(`  locations: ${result.content.locations.size}`);
    console.log(`  actions: ${result.content.actions.size}`);
    console.log(`  events: ${result.content.events.size}`);
    console.log(`  items: ${result.content.items.size}`);
    console.log(`  achievements: ${result.content.achievements.size}`);
    console.log(`  endings: ${result.content.endings.size}`);
    console.log(`  shops: ${result.content.shops.size}`);
    console.log(`  hash: ${result.contentSnapshotHash}`);
    process.exit(0);
  }

  for (const w of warnings) {
    console.warn(`! ${w.source}: ${w.message}`);
  }
  for (const e of errors) {
    console.error(`✗ ${e.source}: ${e.message}`);
  }
  console.log(
    `\n${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`,
  );
  process.exit(errors.length > 0 ? 1 : 0);
}

main();
