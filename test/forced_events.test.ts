/**
 * End-to-end forced-event flow checks against real packed content.
 *
 * - isekai_test ev_day1_arrival: forced + choices → engine pauses after the
 *   pre-run setup, ongoing_event is set, event_log has one entry.
 * - micro ev_finale_reflection: forced + no choices → fires silently when
 *   phase=finale (turn 3); appears in event_log without pausing.
 */

import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadContent } from '../src/engine/content_loader';
import { makeFreshProgress, reduce, startNewRun } from '../src/engine/reducer';
import { generateInitialSeed } from '../src/engine/rng';
import type { Intent, ReducerContext, SessionState } from '../src/types/intent';
import type { PlayerProgress } from '../src/types/progress';

const MICRO = resolve(__dirname, 'fixtures/micro_universe');
const ISEKAI = resolve(__dirname, '..', '..', 'isekai_test', 'content');
const HAS_ISEKAI = existsSync(ISEKAI);

interface Driver {
  session: SessionState;
  progress: PlayerProgress;
  ctx: ReducerContext;
  dispatch: (intent: Intent) => void;
}

async function startDriver(contentDir: string, seed = 1): Promise<Driver> {
  const loaded = await loadContent(contentDir);
  const errors = loaded.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) throw new Error(JSON.stringify(errors));
  const ctx: ReducerContext = {
    universe: loaded.universe,
    content: loaded.content,
    progress: makeFreshProgress(loaded.universe.id),
    content_snapshot_hash: loaded.contentSnapshotHash,
  };
  let session: SessionState = startNewRun();
  let progress = ctx.progress;
  const dispatch = (intent: Intent) => {
    const r = reduce(session, intent, { ...ctx, progress });
    if (!r.ok) throw new Error(`${intent.kind}: ${JSON.stringify(r.error)}`);
    session = r.session;
    progress = r.progress;
  };
  // Seed pre-run with the first protagonist; downstream tests advance via dispatch.
  const protagonist = Array.from(loaded.content.characters.values()).find((c) => c.is_protagonist);
  if (!protagonist) throw new Error('no is_protagonist character in fixture');
  dispatch({ kind: 'select_protagonist', protagonist_id: protagonist.id });

  // Fill any discrete_choice steps with the first option.
  for (const step of loaded.universe.pre_run_setup_steps) {
    if (step.kind !== 'discrete_choice') continue;
    const opt = step.options[0];
    if (!opt) continue;
    dispatch({ kind: 'select_discrete_option', step_id: step.step_id, option_id: opt.id });
  }
  // select_items if the universe has one.
  if (loaded.universe.pre_run_setup_steps.some((s) => s.kind === 'select_items')) {
    dispatch({ kind: 'select_items', item_ids: [] });
  }
  dispatch({ kind: 'confirm_departure', initial_rng_seed: seed ?? generateInitialSeed() });

  // Bun's let/const closure means we need a getter for the latest state.
  return {
    get session() {
      return session;
    },
    get progress() {
      return progress;
    },
    ctx,
    dispatch,
  } as Driver;
}

describe('forced event flow — micro ev_finale_reflection (forced + no choices)', () => {
  test('does not fire before phase=finale', async () => {
    const d = await startDriver(MICRO);
    if (d.session.kind !== 'in_run') throw new Error('not in_run after setup');
    expect(d.session.run.current_turn).toBe(1);
    expect(d.session.run.event_log.some((e) => e.event_id === 'ev_finale_reflection')).toBe(false);
    expect(d.session.run.ongoing_event).toBeUndefined();
  });

  test('fires silently when entering turn 3 (phase=finale)', async () => {
    const d = await startDriver(MICRO);
    d.dispatch({ kind: 'end_turn' }); // turn 1 -> 2
    d.dispatch({ kind: 'end_turn' }); // turn 2 -> 3, finale fires
    if (d.session.kind !== 'in_run') throw new Error('expected in_run');
    expect(d.session.run.current_turn).toBe(3);
    expect(d.session.run.event_log.some((e) => e.event_id === 'ev_finale_reflection')).toBe(true);
    // forced + no choices → never paused
    expect(d.session.run.ongoing_event).toBeUndefined();
  });

  test('does not double-fire (once_per_run)', async () => {
    const d = await startDriver(MICRO);
    d.dispatch({ kind: 'end_turn' });
    d.dispatch({ kind: 'end_turn' });
    if (d.session.kind !== 'in_run') throw new Error('expected in_run');
    const count = d.session.run.event_log.filter(
      (e) => e.event_id === 'ev_finale_reflection',
    ).length;
    expect(count).toBe(1);
  });
});

describe.if(HAS_ISEKAI)('forced event flow — isekai ev_day1_arrival (forced + choices)', () => {
  test('engine pauses after confirm_departure with ongoing_event=ev_day1_arrival', async () => {
    const d = await startDriver(ISEKAI);
    if (d.session.kind !== 'in_run') throw new Error('not in_run after setup');
    expect(d.session.run.current_turn).toBe(1);
    expect(d.session.run.ongoing_event?.event_id).toBe('ev_day1_arrival');
    expect(d.session.run.event_log.some((e) => e.event_id === 'ev_day1_arrival')).toBe(true);
  });

  test('select_choice resolves the pause and applies effects', async () => {
    const d = await startDriver(ISEKAI);
    d.dispatch({ kind: 'select_choice', event_id: 'ev_day1_arrival', choice_id: 'ask_for_work' });
    if (d.session.kind !== 'in_run') throw new Error('expected in_run');
    // ev_day1_arrival itself is resolved; the choice may branch into a follow-up
    // event (e.g. ev_day1_result_work) that re-pauses — acceptable.
    expect(d.session.run.ongoing_event?.event_id).not.toBe('ev_day1_arrival');
    // ask_for_work effects must have applied even if a branch_to_event_id paused us.
    expect(d.session.run.skills.etiquette ?? 0).toBeGreaterThanOrEqual(3);
    expect(d.session.run.relationships.char_liora ?? 0).toBeGreaterThanOrEqual(2);
  });
});
