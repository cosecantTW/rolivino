#!/usr/bin/env bun
/**
 * Demo playthrough — non-interactive scripted run for engine validation.
 * Useful for CI, replay determinism checks, and showcasing the full lifecycle.
 *
 * Usage: bun src/cli/demo_playthrough.ts <content-dir>
 */

import { loadContent } from '../engine/content_loader';
import { makeFreshProgress, reduce, startNewRun } from '../engine/reducer';
import type { Intent, ReducerContext, SessionState } from '../types/intent';
import type { LocalizedString } from '../types/universe';

function loc(s: LocalizedString | undefined, fallback = ''): string {
  if (s === undefined) return fallback;
  if (typeof s === 'string') return s;
  return s['zh-TW'] ?? s['en'] ?? Object.values(s)[0] ?? fallback;
}

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: bun src/cli/demo_playthrough.ts <content-dir>');
    process.exit(2);
  }

  const loaded = await loadContent(dir);
  if (loaded.diagnostics.some((d) => d.severity === 'error')) {
    console.error('Content has errors:');
    for (const d of loaded.diagnostics)
      console.error(`  [${d.severity}] ${d.source}: ${d.message}`);
    process.exit(1);
  }

  const ctx: ReducerContext = {
    universe: loaded.universe,
    content: loaded.content,
    progress: makeFreshProgress(loaded.universe.id),
    content_snapshot_hash: loaded.contentSnapshotHash,
  };

  console.log('═══ rolivino demo playthrough ═══');
  console.log(
    `Universe: ${loc(loaded.universe.name)}  (hash: ${loaded.contentSnapshotHash.slice(0, 12)}…)`,
  );

  const intents: Intent[] = [
    { kind: 'select_protagonist', protagonist_id: 'hero' },
    { kind: 'select_items', item_ids: ['item_lucky_coin'] },
    { kind: 'confirm_departure', initial_rng_seed: 42 },

    // Turn 1: park -> wander, study
    { kind: 'execute_action', action_id: 'wander', location_id: 'park' },
    {
      kind: 'execute_action',
      action_id: 'talk_to_sage',
      location_id: 'park',
      companion_character_ids: ['sage'],
    },
    // Will trigger ev_sage_advice
  ];

  let session: SessionState = startNewRun();
  let progress = ctx.progress;

  function step(intent: Intent, label?: string) {
    const r = reduce(session, intent, { ...ctx, progress });
    const tag = label ?? intent.kind;
    if (!r.ok) {
      console.log(`✗ ${tag}: ${r.error.code} (${(r.error as { reason?: string }).reason ?? ''})`);
      return false;
    }
    session = r.session;
    progress = r.progress;
    const k = r.session.kind;
    let detail = '';
    if (k === 'in_run') {
      detail = ` → turn ${r.session.run.current_turn}, loc=${r.session.run.current_location_id}, time=${r.session.run.resources.time}${r.session.run.ongoing_event ? `, awaiting choice in ${r.session.run.ongoing_event.event_id}` : ''}`;
    } else if (k === 'run_ended') {
      detail = ` → ENDED with ${r.session.ending_id}`;
    } else if (k === 'pre_run') {
      detail = ` → pre_run (steps=${Object.keys(r.session.selections.discrete_choices).length + (r.session.selections.protagonist_id ? 1 : 0)})`;
    } else {
      detail = ` → ${k}`;
    }
    console.log(`✓ ${tag}${detail}`);
    return true;
  }

  for (const intent of intents) step(intent);

  const sessAny = () => session as SessionState;

  // If we have an ongoing event, pick first choice
  if (sessAny().kind === 'in_run') {
    const s = sessAny();
    if (s.kind === 'in_run' && s.run.ongoing_event) {
      const eventId = s.run.ongoing_event.event_id;
      const event = ctx.content.events.get(eventId);
      const firstChoice = event?.choices?.[0];
      if (firstChoice) {
        step(
          { kind: 'select_choice', event_id: eventId, choice_id: firstChoice.id },
          `select_choice(${firstChoice.id})`,
        );
      }
    }
  }

  // End remaining turns
  while (sessAny().kind === 'in_run') {
    const s = sessAny();
    if (s.kind !== 'in_run') break;
    if (s.run.ongoing_event) {
      const eventId = s.run.ongoing_event.event_id;
      const event = ctx.content.events.get(eventId);
      const firstChoice = event?.choices?.[0];
      if (firstChoice) {
        step(
          { kind: 'select_choice', event_id: eventId, choice_id: firstChoice.id },
          `select_choice(${firstChoice.id})`,
        );
      } else {
        console.log('event with no choices is in ongoing state; engine bug');
        break;
      }
    } else {
      step({ kind: 'end_turn' });
    }
  }

  const final = sessAny();
  if (final.kind === 'run_ended') {
    const ending = ctx.content.endings.get(final.ending_id);
    console.log('\n══════ RUN END ══════');
    console.log(`Ending: ${loc(ending?.name ?? final.ending_id)}`);
    console.log(`  ${loc(ending?.description ?? '')}`);
    console.log(`Achievements in run: ${final.run.achieved_in_run.length}`);
    console.log(`Final personality: ${JSON.stringify(final.run.personality_vector)}`);
    console.log(`Final skills: ${JSON.stringify(final.run.skills)}`);
    console.log(`Final relationships: ${JSON.stringify(final.run.relationships)}`);
    console.log(`\nPlayerProgress:`);
    console.log(`  endings unlocked: ${progress.unlocked_endings.join(', ')}`);
    console.log(`  events_seen_ever: ${progress.events_seen_ever.length}`);
    console.log(`  run_history: ${progress.run_history.length} run(s)`);
  }
}

main().catch((err) => {
  console.error('Demo crashed:', err);
  process.exit(1);
});
