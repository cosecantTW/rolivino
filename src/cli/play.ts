#!/usr/bin/env bun

/**
 * CLI play tool — interactive terminal-based playthrough of a rolivino content tree.
 * Usage: bun run play -- <content-dir>
 *
 * Renders SessionState as text, prompts player for numeric choices, drives reducer.
 * Demonstrates engine end-to-end without web UI.
 */

import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { evaluateCondition } from '../engine/condition';
import { loadContent } from '../engine/content_loader';
import { resolveEnding } from '../engine/ending';
import { getCurrentPhaseId } from '../engine/phase';
import { makeFreshProgress, reduce, startNewRun, toMainMenu } from '../engine/reducer';
import { generateInitialSeed } from '../engine/rng';
import type { Choice } from '../types/event';
import type { Intent, ReducerContext, SessionState } from '../types/intent';
import type { LocalizedString } from '../types/universe';

// ---------- Helpers ----------

function loc(s: LocalizedString | undefined, fallback = ''): string {
  if (s === undefined) return fallback;
  if (typeof s === 'string') return s;
  return s['zh-TW'] ?? s['en'] ?? Object.values(s)[0] ?? fallback;
}

function hr(): string {
  return '─'.repeat(60);
}

function describeBand(value: number, bands: { from: number; label: LocalizedString }[]): string {
  let best: { from: number; label: LocalizedString } | undefined;
  for (const b of bands) {
    if (value >= b.from && (best === undefined || b.from > best.from)) best = b;
  }
  return best ? loc(best.label) : `${value}`;
}

// ---------- Renderer ----------

function renderHud(
  session: Extract<SessionState, { kind: 'in_run' }>,
  ctx: ReducerContext,
): string {
  const run = session.run;
  const phaseId = getCurrentPhaseId(run.current_turn, ctx.universe);
  const phaseName =
    ctx.universe.turn.phase_markers.find((m) => m.id === phaseId)?.name ??
    ctx.universe.turn.default_phase.name;
  const totalTurns = ctx.universe.turn.total_turns;
  const unitLabel = loc(ctx.universe.turn.unit_label);

  const resourceLines: string[] = [];
  for (const r of ctx.universe.resource_types) {
    const v = run.resources[r.id] ?? 0;
    resourceLines.push(`  ${loc(r.label)}: ${v}`);
  }

  const location = ctx.content.locations.get(run.current_location_id);

  return [
    hr(),
    `${unitLabel} ${run.current_turn}/${totalTurns} · ${loc(phaseName)} · @ ${loc(location?.name, run.current_location_id)}`,
    resourceLines.join('\n'),
    hr(),
  ].join('\n');
}

function renderMenu(items: { label: string; disabled?: string }[]): string {
  return items
    .map((it, i) => {
      const tag = it.disabled ? ` (${it.disabled})` : '';
      return `  ${i + 1}) ${it.label}${tag}`;
    })
    .join('\n');
}

// ---------- Prompt ----------

const rl = createInterface({ input, output });

async function promptNumber(prompt: string, max: number): Promise<number> {
  while (true) {
    const ans = (await rl.question(`${prompt} [1-${max}]: `)).trim();
    const n = Number.parseInt(ans, 10);
    if (Number.isInteger(n) && n >= 1 && n <= max) return n;
    console.log(`(invalid; please enter 1..${max})`);
  }
}

// ---------- Pre-run flow ----------

async function runPreRun(
  ctx: ReducerContext,
): Promise<{ session: SessionState; progress: typeof ctx.progress } | null> {
  let session: SessionState = startNewRun();
  let progress = ctx.progress;

  for (const step of ctx.universe.pre_run_setup_steps) {
    if (step.kind === 'select_protagonist') {
      const protagonists = Array.from(ctx.content.characters.values()).filter(
        (c) => c.is_protagonist,
      );
      console.log(`\n=== ${loc(ctx.universe.name)} ===\n`);
      console.log('Choose your protagonist:');
      console.log(
        renderMenu(
          protagonists.map((p) => ({
            label: `${loc(p.display_name)} — ${loc(p.short_description)}`,
          })),
        ),
      );
      const idx = await promptNumber('Select', protagonists.length);
      const chosen = protagonists[idx - 1];
      if (!chosen) return null;
      const r = reduce(
        session,
        { kind: 'select_protagonist', protagonist_id: chosen.id },
        { ...ctx, progress },
      );
      if (!r.ok) {
        console.error('error:', r.error);
        return null;
      }
      session = r.session;
      progress = r.progress;
    } else if (step.kind === 'discrete_choice') {
      console.log(`\n${loc(step.title)}`);
      if (step.description) console.log(loc(step.description));
      console.log(
        renderMenu(
          step.options.map((o) => ({
            label: `${loc(o.label)}${o.description ? ` — ${loc(o.description)}` : ''}`,
          })),
        ),
      );
      const idx = await promptNumber('Select', step.options.length);
      const opt = step.options[idx - 1];
      if (!opt) return null;
      const r = reduce(
        session,
        { kind: 'select_discrete_option', step_id: step.step_id, option_id: opt.id },
        { ...ctx, progress },
      );
      if (!r.ok) {
        console.error('error:', r.error);
        return null;
      }
      session = r.session;
      progress = r.progress;
    } else if (step.kind === 'select_items') {
      const unlocked = progress.unlocked_item_library.filter((id) => ctx.content.items.has(id));
      console.log(`\nSelect items to bring (max ${step.max_slots}):`);
      if (unlocked.length === 0) {
        console.log('  (no items unlocked yet — skipping)');
        const r = reduce(session, { kind: 'select_items', item_ids: [] }, { ...ctx, progress });
        if (!r.ok) return null;
        session = r.session;
        progress = r.progress;
      } else {
        const opts = unlocked.map((id) => {
          const it = ctx.content.items.get(id);
          return { id, label: it ? `${loc(it.name)} — ${loc(it.description)}` : id };
        });
        console.log(
          renderMenu([
            ...opts.map((o) => ({ label: o.label })),
            { label: '(skip; bring nothing)' },
          ]),
        );
        const idx = await promptNumber('Select', opts.length + 1);
        const item_ids =
          idx > opts.length ? [] : [opts[idx - 1]?.id].filter((x): x is string => x !== undefined);
        const r = reduce(session, { kind: 'select_items', item_ids }, { ...ctx, progress });
        if (!r.ok) return null;
        session = r.session;
        progress = r.progress;
      }
    } else if (step.kind === 'departure_confirmation') {
      console.log('\nReady to begin?');
      console.log(renderMenu([{ label: 'Begin' }, { label: 'Abandon and return' }]));
      const idx = await promptNumber('Select', 2);
      if (idx === 2) {
        const r = reduce(session, { kind: 'abandon_run' }, { ...ctx, progress });
        if (!r.ok) return null;
        return { session: r.session, progress: r.progress };
      }
      const seed = generateInitialSeed();
      const r = reduce(
        session,
        { kind: 'confirm_departure', initial_rng_seed: seed },
        { ...ctx, progress },
      );
      if (!r.ok) {
        console.error('confirm_departure failed:', r.error);
        return null;
      }
      session = r.session;
      progress = r.progress;
    }
  }

  return { session, progress };
}

// ---------- In-run loop ----------

async function runInRun(
  initialSession: Extract<SessionState, { kind: 'in_run' }>,
  initialProgress: typeof ctx.progress,
  ctx: ReducerContext,
): Promise<{ session: SessionState; progress: typeof ctx.progress }> {
  let session: SessionState = initialSession;
  let progress = initialProgress;

  while (session.kind === 'in_run') {
    const run = session.run;
    console.log(`\n${renderHud(session, ctx)}`);

    if (run.ongoing_event) {
      const event = ctx.content.events.get(run.ongoing_event.event_id);
      if (!event) {
        console.error('Engine bug: ongoing_event references unknown event id');
        break;
      }
      // Render scenes
      console.log(`\n[${loc(event.title)}]\n`);
      for (const scene of event.scenes) {
        const speaker = scene.speaker
          ? loc(ctx.content.characters.get(scene.speaker)?.display_name ?? scene.speaker)
          : '';
        const prefix = speaker ? `${speaker}: ` : '';
        console.log(`  ${prefix}${loc(scene.text)}`);
      }
      // Render choices
      const visibleChoices: { choice: Choice; label: string; disabledHint?: string }[] = [];
      for (const ch of event.choices ?? []) {
        let disabledHint: string | undefined;
        if (ch.requires) {
          const condCtx = {
            state: run,
            progress,
            universe: ctx.universe,
            content: ctx.content,
            customPredicates: ctx.customPredicates,
          };
          if (!evaluateCondition(ch.requires, condCtx)) {
            if (ch.unmet_display === 'hide') continue;
            disabledHint = ch.unmet_hint ? loc(ch.unmet_hint) : 'unavailable';
          }
        }
        visibleChoices.push({ choice: ch, label: loc(ch.text), disabledHint });
      }
      console.log('\nChoose:');
      console.log(
        renderMenu(visibleChoices.map((c) => ({ label: c.label, disabled: c.disabledHint }))),
      );
      const idx = await promptNumber('Select', visibleChoices.length);
      const picked = visibleChoices[idx - 1];
      if (!picked || picked.disabledHint) {
        console.log('(invalid choice)');
        continue;
      }
      const r = reduce(
        session,
        { kind: 'select_choice', event_id: event.id, choice_id: picked.choice.id },
        { ...ctx, progress },
      );
      if (!r.ok) {
        console.error('error:', r.error);
        continue;
      }
      session = r.session;
      progress = r.progress;
    } else {
      // Player view: pick action at current location
      const location = ctx.content.locations.get(run.current_location_id);
      if (!location) {
        console.error(`Engine bug: current_location_id ${run.current_location_id} not found`);
        break;
      }
      const actionMenu: { label: string; intent: Intent; disabledHint?: string }[] = [];
      for (const aid of location.available_action_ids) {
        const action = ctx.content.actions.get(aid);
        if (!action) continue;
        const condCtx = {
          state: run,
          progress,
          universe: ctx.universe,
          content: ctx.content,
          customPredicates: ctx.customPredicates,
        };
        let disabledHint: string | undefined;
        if (action.availability && !evaluateCondition(action.availability, condCtx)) {
          disabledHint = 'requires';
        }
        if (action.resource_costs) {
          for (const [r, c] of Object.entries(action.resource_costs)) {
            if ((run.resources[r] ?? 0) < c) {
              disabledHint = `needs ${c} ${r}`;
              break;
            }
          }
        }
        const baseLabel = loc(action.label);
        const costLabel = action.resource_costs
          ? ` (${Object.entries(action.resource_costs)
              .map(([k, v]) => `-${v} ${k}`)
              .join(', ')})`
          : '';
        actionMenu.push({
          label: `${baseLabel}${costLabel}`,
          intent: { kind: 'execute_action', action_id: aid, location_id: location.id },
          disabledHint,
        });
      }

      // Other locations to move to (executing an action there)
      for (const other of ctx.content.locations.values()) {
        if (other.id === location.id) continue;
        actionMenu.push({
          label: `Go to ${loc(other.name)} ⤴`,
          intent: { kind: 'execute_action', action_id: '_move', location_id: other.id },
          disabledHint: 'use action at destination',
        });
      }

      const finalMenu = [
        ...actionMenu,
        { label: 'End turn', intent: { kind: 'end_turn' } as Intent, disabledHint: undefined },
        {
          label: 'Abandon run',
          intent: { kind: 'abandon_run' } as Intent,
          disabledHint: undefined,
        },
      ];
      console.log('\nWhat do you do?');
      console.log(renderMenu(finalMenu.map((m) => ({ label: m.label, disabled: m.disabledHint }))));
      const idx = await promptNumber('Select', finalMenu.length);
      const picked = finalMenu[idx - 1];
      if (!picked) continue;
      if (picked.disabledHint && picked.intent.kind === 'execute_action') {
        // Special: "go to" entries are visual; use the location's actions instead by warping current view
        if (picked.intent.action_id === '_move') {
          // Trigger by listing target's actions on next iteration via switching current location through its first action
          const target = ctx.content.locations.get(picked.intent.location_id);
          const firstAid = target?.available_action_ids[0];
          if (firstAid) {
            const r = reduce(
              session,
              {
                kind: 'execute_action',
                action_id: firstAid,
                location_id: picked.intent.location_id,
              },
              { ...ctx, progress },
            );
            if (!r.ok) {
              console.log(`(cannot go: ${formatError(r.error)})`);
              continue;
            }
            session = r.session;
            progress = r.progress;
          }
          continue;
        }
        console.log(`(${picked.disabledHint})`);
        continue;
      }
      const r = reduce(session, picked.intent, { ...ctx, progress });
      if (!r.ok) {
        console.log(`(${formatError(r.error)})`);
        continue;
      }
      session = r.session;
      progress = r.progress;
    }
  }

  return { session, progress };
}

function formatError(err: {
  code: string;
  reason?: string;
  resource_id?: string;
  required?: number;
  have?: number;
}): string {
  if (err.code === 'resource_insufficient') {
    return `not enough ${err.resource_id} (need ${err.required}, have ${err.have})`;
  }
  return err.reason ?? err.code;
}

// ---------- Run-end ceremony ----------

function renderRunEnd(
  session: Extract<SessionState, { kind: 'run_ended' }>,
  ctx: ReducerContext,
): string {
  const ending = ctx.content.endings.get(session.ending_id);
  const lines: string[] = [];
  lines.push('');
  lines.push(hr());
  lines.push('YEAR-END CEREMONY');
  lines.push(hr());

  // Personality vector reveal
  lines.push('\nYour personality emerged:');
  for (const dim of ctx.universe.personality_dimensions) {
    const v = session.run.personality_vector[dim.axis_id] ?? 0;
    const polarLabel =
      v < -25 ? loc(dim.pole_negative_label) : v > 25 ? loc(dim.pole_positive_label) : 'balanced';
    lines.push(`  ${dim.axis_id}: ${v >= 0 ? '+' : ''}${v.toFixed(0)} (${polarLabel})`);
  }

  // Skills (descriptive)
  if (Object.keys(session.run.skills).length > 0) {
    lines.push('\nSkills:');
    for (const sk of ctx.universe.skill_types) {
      const v = session.run.skills[sk.id] ?? 0;
      const desc = describeBand(v, ctx.universe.descriptors.skill);
      lines.push(`  ${loc(sk.label)}: ${desc}`);
    }
  }

  // Relationships
  const rels = Object.entries(session.run.relationships);
  if (rels.length > 0) {
    lines.push('\nRelationships:');
    for (const [cid, v] of rels) {
      const ch = ctx.content.characters.get(cid);
      const desc = describeBand(v, ctx.universe.descriptors.relationship);
      lines.push(`  ${loc(ch?.display_name ?? cid)}: ${desc}`);
    }
  }

  lines.push('');
  lines.push(`✦ ${loc(ending?.name ?? `Unnamed (${session.ending_id})`)} ✦`);
  if (ending) lines.push(`\n  ${loc(ending.description)}`);

  if (session.run.achieved_in_run.length > 0) {
    lines.push(`\nAchievements unlocked this run: ${session.run.achieved_in_run.join(', ')}`);
  }

  lines.push(hr());
  return lines.join('\n');
}

// ---------- Main ----------

let ctx: ReducerContext;

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: bun run play -- <content-dir>');
    process.exit(2);
  }

  const loaded = await loadContent(dir);
  if (loaded.diagnostics.some((d) => d.severity === 'error')) {
    console.error('Content has errors. Run `bun run lint:content -- <dir>` to inspect.');
    process.exit(1);
  }

  ctx = {
    universe: loaded.universe,
    content: loaded.content,
    progress: makeFreshProgress(loaded.universe.id),
    content_snapshot_hash: loaded.contentSnapshotHash,
  };

  // For demo purposes, pre-unlock a sample item.
  if (loaded.content.items.size > 0) {
    const firstItemId = Array.from(loaded.content.items.keys())[0];
    if (firstItemId) ctx.progress.unlocked_item_library.push(firstItemId);
  }

  let progress = ctx.progress;
  while (true) {
    const pre = await runPreRun({ ...ctx, progress });
    if (!pre) {
      console.log('Bye.');
      break;
    }
    if (pre.session.kind === 'main_menu') {
      progress = pre.progress;
      continue;
    }
    if (pre.session.kind !== 'in_run') {
      console.log('Bye.');
      break;
    }
    const result = await runInRun(pre.session, pre.progress, { ...ctx, progress });
    progress = result.progress;
    if (result.session.kind === 'run_ended') {
      console.log(renderRunEnd(result.session, { ...ctx, progress }));
      const r = reduce(result.session, { kind: 'abandon_run' }, { ...ctx, progress });
      if (r.ok) progress = r.progress;
    }
    console.log('\nReturn to main menu? (1=play again, 2=quit)');
    const idx = await promptNumber('Select', 2);
    if (idx === 2) break;
    void toMainMenu;
  }

  rl.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('CLI crashed:', err);
  process.exit(1);
});
