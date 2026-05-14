/**
 * Reducer — top-level engine dispatch for all 10 Intent kinds.
 * Pure: returns ReducerResult; never mutates inputs; deterministic given same (session, intent, ctx).
 * See docs/runtime_flow.md for the full lifecycle contract.
 */

import type { Action } from '../types/action';
import type { Event } from '../types/event';
import type {
  EngineError,
  Intent,
  PreRunSelections,
  Reducer,
  ReducerContext,
  ReducerResult,
  SessionState,
} from '../types/intent';
import type { PlayerProgress, UniverseCompletion } from '../types/progress';
import type { ActionLogEntry, EventLogEntry, RunState } from '../types/runstate';
import type { Universe } from '../types/universe';
import { checkAchievements } from './achievement';
import { type ConditionContext, evaluateCondition } from './condition';
import { applyEffect, applyEffects, type EffectContext } from './effect';
import { resolveEnding } from './ending';
import { eligibleEvents } from './event_trigger';
import { clampResource, effectiveMax, effectivePerTurn } from './resource';
import { rollProbability } from './rng';

// ---------- helpers ----------

function fail(session: SessionState, progress: PlayerProgress, error: EngineError): ReducerResult {
  return { ok: false, error, session, progress };
}

function ok(session: SessionState, progress: PlayerProgress): ReducerResult {
  return { ok: true, session, progress };
}

function appendIntent(intentLog: Intent[], intent: Intent): Intent[] {
  return [...intentLog, intent];
}

function buildEffectContext(ctx: ReducerContext): EffectContext {
  return { universe: ctx.universe, content: ctx.content, customEffects: ctx.customEffects };
}

function buildConditionContext(
  state: RunState,
  progress: PlayerProgress,
  ctx: ReducerContext,
): ConditionContext {
  return {
    state,
    progress,
    universe: ctx.universe,
    content: ctx.content,
    customPredicates: ctx.customPredicates,
  };
}

// ---------- Achievement application after any state change ----------

function processAchievements(
  state: RunState,
  progress: PlayerProgress,
  ctx: ReducerContext,
): { state: RunState; progress: PlayerProgress } {
  const condCtx = buildConditionContext(state, progress, ctx);
  const newly = checkAchievements(condCtx);
  if (newly.length === 0) return { state, progress };

  let s = state;
  let p = progress;
  for (const ach of newly) {
    p = { ...p, unlocked_achievements: [...p.unlocked_achievements, ach.id] };
    s = {
      ...s,
      achieved_in_run: [...s.achieved_in_run, ach.id],
      deferred_notifications: [
        ...s.deferred_notifications,
        { kind: 'achievement_unlocked', ref_id: ach.id, turn: s.current_turn },
      ],
    };
    if (ach.rewards && ach.rewards.length > 0) {
      const r = applyEffects(s, p, ach.rewards, buildEffectContext(ctx));
      s = r.state;
      p = r.progress;
    }
  }
  return { state: s, progress: p };
}

// ---------- Event firing ----------

interface FireResult {
  state: RunState;
  progress: PlayerProgress;
  paused: boolean;
}

function fireEvent(
  state: RunState,
  progress: PlayerProgress,
  event: Event,
  ctx: ReducerContext,
): FireResult {
  const newCount = (state.event_occurrence_counts[event.id] ?? 0) + 1;
  const entry: EventLogEntry = { turn: state.current_turn, event_id: event.id };
  let s: RunState = {
    ...state,
    event_log: [...state.event_log, entry],
    event_occurrence_counts: { ...state.event_occurrence_counts, [event.id]: newCount },
  };
  let p = progress;

  const hasChoices = (event.choices ?? []).length > 0;
  if (hasChoices) {
    s = { ...s, ongoing_event: { event_id: event.id } };
    return { state: s, progress: p, paused: true };
  }

  if (event.outcomes && event.outcomes.length > 0) {
    const r = applyEffects(s, p, event.outcomes, buildEffectContext(ctx));
    s = r.state;
    p = r.progress;
  }
  const ach = processAchievements(s, p, ctx);
  return { state: ach.state, progress: ach.progress, paused: false };
}

function drainQueue(state: RunState, progress: PlayerProgress, ctx: ReducerContext): FireResult {
  let s = state;
  let p = progress;
  while (s.pending_event_queue.length > 0) {
    const eventId = s.pending_event_queue[0];
    if (eventId === undefined) break;
    s = { ...s, pending_event_queue: s.pending_event_queue.slice(1) };
    const event = ctx.content.events.get(eventId);
    if (!event) continue; // unknown event - drop and continue
    const r = fireEvent(s, p, event, ctx);
    s = r.state;
    p = r.progress;
    if (r.paused) return { state: s, progress: p, paused: true };
  }
  return { state: s, progress: p, paused: false };
}

function scanForcedEvents(
  state: RunState,
  progress: PlayerProgress,
  ctx: ReducerContext,
): FireResult {
  let s = state;
  let p = progress;
  const firedInScan = new Set<string>();
  // Re-eval candidates after each fire because state changes may add/remove eligibility.
  for (let i = 0; i < 1000; i++) {
    const candidates = eligibleEvents(buildConditionContext(s, p, ctx), {
      forcedOnly: true,
    }).filter((event) => !firedInScan.has(event.id));
    if (candidates.length === 0) break;
    const event = candidates[0];
    if (!event) break;
    firedInScan.add(event.id);
    const r = fireEvent(s, p, event, ctx);
    s = r.state;
    p = r.progress;
    if (r.paused) return { state: s, progress: p, paused: true };
  }
  return { state: s, progress: p, paused: false };
}

function scanOneNaturalEvent(
  state: RunState,
  progress: PlayerProgress,
  ctx: ReducerContext,
): FireResult {
  const condCtx = buildConditionContext(state, progress, ctx);
  const candidates = eligibleEvents(condCtx, { forcedOnly: false });
  let s = state;
  const p = progress;
  for (const event of candidates) {
    const probability = event.probability ?? 1;
    if (probability >= 1) {
      const r = fireEvent(s, p, event, ctx);
      return { ...r };
    }
    const roll = rollProbability(s.rng_state, probability);
    s = { ...s, rng_state: roll.nextState };
    if (roll.hit) {
      const r = fireEvent(s, p, event, ctx);
      return { ...r };
    }
  }
  return { state: s, progress: p, paused: false };
}

// ---------- Pre-run setup ----------

function emptyPreRunSelections(): PreRunSelections {
  return { discrete_choices: {}, item_ids: [], current_step_index: 0 };
}

function buildInitialRunState(
  selections: PreRunSelections,
  initialRngSeed: number,
  ctx: ReducerContext,
): { state: RunState; progress: PlayerProgress } | EngineError {
  const { universe, content, progress: progressIn, content_snapshot_hash } = ctx;

  if (!selections.protagonist_id) {
    return { code: 'invalid_state_transition', reason: 'protagonist not selected' };
  }
  const protagonist = content.characters.get(selections.protagonist_id);
  if (!protagonist) {
    return {
      code: 'content_not_found',
      ref_type: 'character',
      id: selections.protagonist_id,
    };
  }

  // Personality vector with bias.
  const personality_vector: Record<string, number> = {};
  for (const dim of universe.personality_dimensions) {
    const initial = dim.initial_value;
    const bias = protagonist.starting_personality_bias?.[dim.axis_id] ?? 0;
    personality_vector[dim.axis_id] = initial + bias;
  }

  // Skills with initial + bias.
  const skills: Record<string, number> = {};
  for (const sk of universe.skill_types) {
    const initial = sk.initial_value;
    const bias = protagonist.starting_skills?.[sk.id] ?? 0;
    skills[sk.id] = initial + bias;
  }

  // Resources: clamp current to base max (modifiers haven't been applied yet at this step).
  const resources: Record<string, number> = {};
  for (const r of universe.resource_types) {
    resources[r.id] = r.max ?? r.per_turn_amount;
  }

  let state: RunState = {
    universe_id: universe.id,
    content_version: universe.content_version,
    content_snapshot_hash,
    active_protagonist_id: selections.protagonist_id,
    current_turn: 1,
    current_location_id: universe.starting_location_id,
    personality_vector,
    skills,
    relationships: { ...(protagonist.starting_relationships ?? {}) },
    reputations: { ...(protagonist.starting_reputations ?? {}) },
    resources,
    resource_modifiers: [],
    flags: {},
    loadout_item_ids: [...selections.item_ids],
    in_run_inventory: [],
    event_log: [],
    event_occurrence_counts: {},
    pending_event_queue: [],
    achieved_in_run: [],
    deferred_notifications: [],
    action_log: [],
    initial_rng_seed: initialRngSeed,
    rng_state: initialRngSeed,
  };
  let progress = progressIn;

  // Apply discrete_choice options' PreRunEffects.
  for (const step of universe.pre_run_setup_steps) {
    if (step.kind !== 'discrete_choice') continue;
    const optionId = selections.discrete_choices[step.step_id];
    if (!optionId) continue;
    const option = step.options.find((o) => o.id === optionId);
    if (!option?.effects) continue;
    for (const eff of option.effects) {
      const cv = stepEffectToEffect(eff);
      if (!cv) continue;
      const r = applyEffect(state, progress, cv, buildEffectContext(ctx));
      state = r.state;
      progress = r.progress;
    }
  }

  // Apply loadout items' effects.
  for (const itemId of selections.item_ids) {
    const item = content.items.get(itemId);
    if (!item || item.activation.kind !== 'loadout') continue;
    const r = applyEffects(state, progress, item.activation.effects, buildEffectContext(ctx));
    state = r.state;
    progress = r.progress;
  }

  // Re-clamp resources to effective max (modifiers may have lowered/raised cap).
  const newResources: Record<string, number> = {};
  for (const r of universe.resource_types) {
    newResources[r.id] = clampResource(
      r.id,
      state.resources[r.id] ?? 0,
      state,
      universe,
      content,
      progress,
    );
  }
  state = { ...state, resources: newResources };

  return { state, progress };
}

/** Convert PreRunEffect (subset) to Effect kinds for applyEffect. Returns undefined for set_flag (handled inline). */
function stepEffectToEffect(
  eff: import('../types/universe').PreRunEffect,
): Parameters<typeof applyEffect>[2] | undefined {
  switch (eff.kind) {
    case 'resource_per_turn_modifier':
      return {
        kind: 'resource_per_turn_modifier',
        resource_id: eff.resource_id,
        delta: eff.delta,
        duration: 'this_run',
      };
    case 'resource_starting_modifier':
      return { kind: 'resource_add', resource_id: eff.resource_id, amount: eff.delta };
    case 'skill_starting_modifier':
      return { kind: 'skill_add', skill_id: eff.skill_id, amount: eff.delta };
    case 'reputation_starting_modifier':
      return { kind: 'reputation_add', circle_id: eff.circle_id, amount: eff.delta };
    case 'set_flag':
      return { kind: 'flag_set', flag: eff.flag };
  }
}

// ---------- Turn-start sequence ----------

function turnStartSequence(
  state: RunState,
  progress: PlayerProgress,
  ctx: ReducerContext,
): FireResult {
  // 2. Reset turn-scoped state
  let s: RunState = {
    ...state,
    last_action_id: undefined,
    current_action_companion_ids: undefined,
    resource_modifiers: state.resource_modifiers.filter(
      (m) => m.expires_at_turn_end === undefined || m.expires_at_turn_end >= state.current_turn,
    ),
  };
  let p = progress;

  // 3. Refresh resources
  const newResources: Record<string, number> = { ...s.resources };
  for (const r of ctx.universe.resource_types) {
    const perTurn = effectivePerTurn(r.id, s, ctx.universe, ctx.content, p);
    const cap = effectiveMax(r.id, s, ctx.universe, ctx.content, p);
    let next = (newResources[r.id] ?? 0) + perTurn;
    if (next < 0) next = 0;
    if (next > cap) next = cap;
    newResources[r.id] = next;
  }
  s = { ...s, resources: newResources };

  // 5. Drain queue
  const drained = drainQueue(s, p, ctx);
  s = drained.state;
  p = drained.progress;
  if (drained.paused) return { state: s, progress: p, paused: true };

  // 6. Forced events (abandon-on-pause)
  const forced = scanForcedEvents(s, p, ctx);
  s = forced.state;
  p = forced.progress;
  if (forced.paused) return { state: s, progress: p, paused: true };

  // 7. Natural events scan (1 max)
  const nat = scanOneNaturalEvent(s, p, ctx);
  return nat;
}

/** Recompute UniverseCompletion from current ContentLibrary totals and PlayerProgress unlocks. */
function computeUniverseCompletion(
  universeId: string,
  progress: PlayerProgress,
  ctx: ReducerContext,
): UniverseCompletion {
  const endingIds = new Set(ctx.content.endings.keys());
  const itemIds = new Set(ctx.content.items.keys());
  const achievementIds = new Set(ctx.content.achievements.keys());

  const unlockedEndings = progress.unlocked_endings.filter((id) => endingIds.has(id));
  const unlockedItems = progress.unlocked_item_library.filter((id) => itemIds.has(id));
  const unlockedAchievements = progress.unlocked_achievements.filter((id) =>
    achievementIds.has(id),
  );

  void universeId; // reserved for future multi-universe content library
  return {
    total_endings: endingIds.size,
    unlocked_endings: unlockedEndings,
    total_items: itemIds.size,
    unlocked_items: unlockedItems,
    total_achievements: achievementIds.size,
    unlocked_achievements: unlockedAchievements,
  };
}

// ---------- Run-end resolution ----------

function resolveRunEnd(
  state: RunState,
  progress: PlayerProgress,
  intentLog: Intent[],
  ctx: ReducerContext,
): { session: SessionState; progress: PlayerProgress } {
  const condCtx = buildConditionContext(state, progress, ctx);

  // 1. EndingResolver
  const ending = resolveEnding({ ...condCtx, customScoreHandlers: ctx.customScoreHandlers });
  const endingId = ending?.id ?? '_unknown';

  // 2. Apply ending.rewards
  let s = state;
  let p = progress;
  if (ending?.rewards && ending.rewards.length > 0) {
    const r = applyEffects(s, p, ending.rewards, buildEffectContext(ctx));
    s = r.state;
    p = r.progress;
  }

  // 4. Update PlayerProgress
  const eventsSet = new Set(p.events_seen_ever);
  for (const e of s.event_log) eventsSet.add(e.event_id);
  const triedSet = new Set(p.tried_protagonist_ids);
  triedSet.add(s.active_protagonist_id);

  const unlockedEndings = p.unlocked_endings.includes(endingId)
    ? p.unlocked_endings
    : [...p.unlocked_endings, endingId];

  p = {
    ...p,
    unlocked_endings: unlockedEndings,
    tried_protagonist_ids: Array.from(triedSet),
    events_seen_ever: Array.from(eventsSet),
    run_history: [
      ...p.run_history,
      {
        run_id: `run_${s.initial_rng_seed}_${s.event_log.length}`,
        universe_id: s.universe_id,
        protagonist_id: s.active_protagonist_id,
        started_at: 0,
        completed_at: 0,
        ending_id: endingId,
        final_personality: { ...s.personality_vector },
        final_skills: { ...s.skills },
        achievements_in_run: [...s.achieved_in_run],
        loadout_item_ids: [...s.loadout_item_ids],
        content_snapshot_hash: s.content_snapshot_hash,
        initial_rng_seed: s.initial_rng_seed,
        intent_log: [...intentLog],
      },
    ],
  };

  // Recompute UniverseCompletion entry from ContentLibrary totals + progress unlocks.
  p = {
    ...p,
    universe_completion: {
      ...p.universe_completion,
      [s.universe_id]: computeUniverseCompletion(s.universe_id, p, ctx),
    },
  };

  // 5. session.kind = 'run_ended'
  return {
    session: { kind: 'run_ended', run: s, ending_id: endingId, intent_log: intentLog },
    progress: p,
  };
}

// ---------- Validation helpers ----------

function validateSelectItems(
  itemIds: readonly string[],
  ctx: ReducerContext,
): EngineError | undefined {
  // Duplicates
  const seen = new Set<string>();
  for (const id of itemIds) {
    if (seen.has(id)) {
      return { code: 'invalid_intent', reason: `duplicate item id: ${id}` };
    }
    seen.add(id);
  }

  // max_slots from matching pre_run_setup_step
  const step = ctx.universe.pre_run_setup_steps.find((s) => s.kind === 'select_items');
  if (!step || step.kind !== 'select_items') {
    if (itemIds.length > 0) {
      return { code: 'invalid_intent', reason: 'universe has no select_items setup step' };
    }
    return undefined;
  }
  if (itemIds.length > step.max_slots) {
    return {
      code: 'invalid_intent',
      reason: `selected ${itemIds.length} items exceeds max_slots ${step.max_slots}`,
    };
  }

  // Per-item: exists, loadout, unlocked
  const unlocked = new Set(ctx.progress.unlocked_item_library);
  for (const id of itemIds) {
    const item = ctx.content.items.get(id);
    if (!item) {
      return { code: 'content_not_found', ref_type: 'item', id };
    }
    if (item.activation.kind !== 'loadout') {
      return {
        code: 'invalid_intent',
        reason: `item ${id} activation is ${item.activation.kind}, not loadout`,
      };
    }
    if (!unlocked.has(id)) {
      return { code: 'invalid_intent', reason: `item ${id} not in unlocked_item_library` };
    }
  }
  return undefined;
}

function validateCompanions(
  action: Action,
  ids: readonly string[] | undefined,
  state: RunState,
  condCtx: ConditionContext,
): EngineError | undefined {
  if (!ids || ids.length === 0) return undefined;

  if (!action.prompts_companion) {
    return {
      code: 'invalid_intent',
      reason: `action ${action.id} does not prompt_companion but ids were supplied`,
    };
  }

  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      return { code: 'invalid_intent', reason: `duplicate companion id: ${id}` };
    }
    seen.add(id);
    if (id === state.active_protagonist_id) {
      return { code: 'invalid_intent', reason: `companion id ${id} is the active protagonist` };
    }
    const character = condCtx.content.characters.get(id);
    if (!character) {
      return { code: 'content_not_found', ref_type: 'character', id };
    }
    if (character.availability && !evaluateCondition(character.availability, condCtx)) {
      return { code: 'condition_failed', condition_path: `character.availability:${id}` };
    }
  }
  return undefined;
}

function validateAction(
  action: Action,
  intent: Extract<Intent, { kind: 'execute_action' }>,
  state: RunState,
  ctx: ReducerContext,
): EngineError | undefined {
  // Action belongs to the location?
  const location = ctx.content.locations.get(intent.location_id);
  if (!location) {
    return { code: 'content_not_found', ref_type: 'location', id: intent.location_id };
  }
  if (!location.available_action_ids.includes(intent.action_id)) {
    return {
      code: 'invalid_intent',
      reason: `action ${intent.action_id} not at location ${intent.location_id}`,
    };
  }

  const condCtx = buildConditionContext(state, ctx.progress, ctx);

  // Location discoverability: hidden/locked locations cannot host action execution.
  if (location.discoverability && !evaluateCondition(location.discoverability, condCtx)) {
    return { code: 'condition_failed', condition_path: 'location.discoverability' };
  }

  // availability
  if (action.availability && !evaluateCondition(action.availability, condCtx)) {
    return { code: 'condition_failed', condition_path: 'action.availability' };
  }

  // Companion validation
  const companionErr = validateCompanions(action, intent.companion_character_ids, state, condCtx);
  if (companionErr) return companionErr;

  // resource costs
  if (action.resource_costs) {
    for (const [resId, cost] of Object.entries(action.resource_costs)) {
      const have = state.resources[resId] ?? 0;
      if (have < cost) {
        return { code: 'resource_insufficient', resource_id: resId, required: cost, have };
      }
    }
  }

  // max_per_turn
  if (action.max_per_turn !== undefined) {
    const thisTurnCount = state.action_log.filter(
      (e) => e.turn === state.current_turn && e.action_id === intent.action_id,
    ).length;
    if (thisTurnCount >= action.max_per_turn) {
      return { code: 'max_per_turn_exceeded', action_id: intent.action_id };
    }
  }

  return undefined;
}

// ---------- Reducer entry ----------

export const reduce: Reducer = (session, intent, ctx) => {
  switch (session.kind) {
    case 'main_menu':
      return fail(session, ctx.progress, {
        code: 'invalid_state_transition',
        reason: 'main_menu requires engine.startNewRun() to enter pre_run',
      });
    case 'pre_run':
      return reducePreRun(session, intent, ctx);
    case 'in_run':
      return reduceInRun(session, intent, ctx);
    case 'run_ended':
      return reduceRunEnded(session, intent, ctx);
  }
};

// ---------- Pre-run dispatch ----------

function reducePreRun(
  session: Extract<SessionState, { kind: 'pre_run' }>,
  intent: Intent,
  ctx: ReducerContext,
): ReducerResult {
  const { selections, intent_log } = session;
  const newLog = appendIntent(intent_log, intent);

  switch (intent.kind) {
    case 'select_protagonist': {
      const next: PreRunSelections = { ...selections, protagonist_id: intent.protagonist_id };
      return ok({ kind: 'pre_run', selections: next, intent_log: newLog }, ctx.progress);
    }
    case 'select_discrete_option': {
      const next: PreRunSelections = {
        ...selections,
        discrete_choices: { ...selections.discrete_choices, [intent.step_id]: intent.option_id },
      };
      return ok({ kind: 'pre_run', selections: next, intent_log: newLog }, ctx.progress);
    }
    case 'select_items': {
      const err = validateSelectItems(intent.item_ids, ctx);
      if (err) return fail(session, ctx.progress, err);
      const next: PreRunSelections = { ...selections, item_ids: [...intent.item_ids] };
      return ok({ kind: 'pre_run', selections: next, intent_log: newLog }, ctx.progress);
    }
    case 'confirm_departure': {
      const built = buildInitialRunState(selections, intent.initial_rng_seed, ctx);
      if ('code' in built) return fail(session, ctx.progress, built);
      let { state, progress } = built;
      const ts = turnStartSequence(state, progress, ctx);
      state = ts.state;
      progress = ts.progress;
      return ok({ kind: 'in_run', run: state, intent_log: newLog }, progress);
    }
    case 'abandon_run':
      return ok({ kind: 'main_menu' }, ctx.progress);
    default:
      return fail(session, ctx.progress, {
        code: 'invalid_state_transition',
        reason: `${intent.kind} not valid in pre_run`,
      });
  }
}

// ---------- In-run dispatch ----------

function reduceInRun(
  session: Extract<SessionState, { kind: 'in_run' }>,
  intent: Intent,
  ctx: ReducerContext,
): ReducerResult {
  const { run, intent_log } = session;
  const newLog = appendIntent(intent_log, intent);

  switch (intent.kind) {
    case 'move_to_location':
      return handleMoveToLocation(run, intent, newLog, ctx);
    case 'execute_action':
      return handleExecuteAction(run, intent, newLog, ctx);
    case 'select_choice':
      return handleSelectChoice(run, intent, newLog, ctx);
    case 'end_turn':
      return handleEndTurn(run, intent_log, newLog, ctx);
    case 'purchase_item':
      return handlePurchaseItem(run, intent, newLog, ctx);
    case 'use_item':
      return handleUseItem(run, intent, newLog, ctx);
    case 'abandon_run':
      // PlayerProgress unlocks already applied via reducer along the way; just drop run.
      return ok({ kind: 'main_menu' }, ctx.progress);
    default:
      return fail(session, ctx.progress, {
        code: 'invalid_state_transition',
        reason: `${intent.kind} not valid in in_run`,
      });
  }
}

function handleMoveToLocation(
  run: RunState,
  intent: Extract<Intent, { kind: 'move_to_location' }>,
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  if (run.ongoing_event) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_state_transition',
      reason: 'event awaiting choice',
    });
  }
  if (intent.location_id === run.current_location_id) {
    // No-op move; treat as success so UI can ignore double-clicks safely.
    return ok({ kind: 'in_run', run, intent_log: newLog }, ctx.progress);
  }
  const target = ctx.content.locations.get(intent.location_id);
  if (!target) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'location',
      id: intent.location_id,
    });
  }

  // Discoverability gate on the destination.
  const condCtx = buildConditionContext(run, ctx.progress, ctx);
  if (target.discoverability && !evaluateCondition(target.discoverability, condCtx)) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'condition_failed',
      condition_path: 'location.discoverability',
    });
  }

  // Connection gate: when the current location declares connections, the move must be
  // listed; declaring an empty connections array means "dead end, no movement". When
  // connections is undefined, treat it as open (back-compat / agent-mode content).
  const from = ctx.content.locations.get(run.current_location_id);
  if (from?.connections) {
    const link = from.connections.find((c) => c.to_location_id === intent.location_id);
    if (!link) {
      return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
        code: 'invalid_intent',
        reason: `no connection from ${run.current_location_id} to ${intent.location_id}`,
      });
    }
  }

  const next: RunState = { ...run, current_location_id: intent.location_id };
  return ok({ kind: 'in_run', run: next, intent_log: newLog }, ctx.progress);
}

function handleExecuteAction(
  run: RunState,
  intent: Extract<Intent, { kind: 'execute_action' }>,
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  if (run.ongoing_event) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_state_transition',
      reason: 'event awaiting choice',
    });
  }
  const action = ctx.content.actions.get(intent.action_id);
  if (!action) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'action',
      id: intent.action_id,
    });
  }
  const validationErr = validateAction(action, intent, run, ctx);
  if (validationErr) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, validationErr);
  }

  // Apply action
  let s: RunState = {
    ...run,
    current_location_id: intent.location_id,
    last_action_id: intent.action_id,
    current_action_companion_ids: intent.companion_character_ids,
  };
  const logEntry: ActionLogEntry = {
    turn: s.current_turn,
    location_id: intent.location_id,
    action_id: intent.action_id,
    companion_character_ids: intent.companion_character_ids,
  };
  s = { ...s, action_log: [...s.action_log, logEntry] };

  let p = ctx.progress;

  // Resource costs
  if (action.resource_costs) {
    for (const [resId, cost] of Object.entries(action.resource_costs)) {
      const next = clampResource(
        resId,
        (s.resources[resId] ?? 0) - cost,
        s,
        ctx.universe,
        ctx.content,
        p,
      );
      s = { ...s, resources: { ...s.resources, [resId]: next } };
    }
  }

  // Action effects
  if (action.effects && action.effects.length > 0) {
    const r = applyEffects(s, p, action.effects, buildEffectContext(ctx));
    s = r.state;
    p = r.progress;
  }

  // Achievements
  const ach = processAchievements(s, p, ctx);
  s = ach.state;
  p = ach.progress;

  // Drain queue
  const drained = drainQueue(s, p, ctx);
  s = drained.state;
  p = drained.progress;
  if (drained.paused) {
    return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
  }

  // One natural event
  const nat = scanOneNaturalEvent(s, p, ctx);
  s = nat.state;
  p = nat.progress;

  return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
}

function handleSelectChoice(
  run: RunState,
  intent: Extract<Intent, { kind: 'select_choice' }>,
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  if (!run.ongoing_event || run.ongoing_event.event_id !== intent.event_id) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_state_transition',
      reason: 'no matching ongoing_event',
    });
  }
  const event = ctx.content.events.get(intent.event_id);
  if (!event) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'event',
      id: intent.event_id,
    });
  }
  const choice = (event.choices ?? []).find((c) => c.id === intent.choice_id);
  if (!choice) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'choice',
      id: intent.choice_id,
    });
  }
  const condCtx = buildConditionContext(run, ctx.progress, ctx);
  if (choice.requires && !evaluateCondition(choice.requires, condCtx)) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'condition_failed',
      condition_path: 'choice.requires',
    });
  }

  // Update event_log entry with choice_id (last entry matching this event_id)
  let s: RunState = run;
  const idx = (() => {
    for (let i = s.event_log.length - 1; i >= 0; i--) {
      if (s.event_log[i]?.event_id === intent.event_id && s.event_log[i]?.choice_id === undefined) {
        return i;
      }
    }
    return -1;
  })();
  if (idx >= 0) {
    const newEventLog = [...s.event_log];
    const target = newEventLog[idx];
    if (target) {
      newEventLog[idx] = { ...target, choice_id: intent.choice_id };
      s = { ...s, event_log: newEventLog };
    }
  }
  let p = ctx.progress;

  // Apply choice.effects
  if (choice.effects && choice.effects.length > 0) {
    const r = applyEffects(s, p, choice.effects, buildEffectContext(ctx));
    s = r.state;
    p = r.progress;
  }

  // Branch or apply outcomes
  s = { ...s, ongoing_event: undefined };
  if (choice.branch_to_event_id) {
    const branchEvent = ctx.content.events.get(choice.branch_to_event_id);
    if (branchEvent) {
      const fired = fireEvent(s, p, branchEvent, ctx);
      s = fired.state;
      p = fired.progress;
      if (fired.paused) {
        return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
      }
    }
  } else if (event.outcomes && event.outcomes.length > 0) {
    const r = applyEffects(s, p, event.outcomes, buildEffectContext(ctx));
    s = r.state;
    p = r.progress;
  }

  // Achievements after choice
  const ach = processAchievements(s, p, ctx);
  s = ach.state;
  p = ach.progress;

  // Drain queue
  const drained = drainQueue(s, p, ctx);
  s = drained.state;
  p = drained.progress;
  if (drained.paused) return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);

  // Natural scan after choice resolution
  const nat = scanOneNaturalEvent(s, p, ctx);
  s = nat.state;
  p = nat.progress;

  return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
}

function applyEndTurnConversions(state: RunState, ctx: ReducerContext): RunState {
  const conversions = ctx.universe.turn.end_turn_conversions;
  if (!conversions || conversions.length === 0) return state;
  let s = state;
  for (const conv of conversions) {
    const fromAmount = s.resources[conv.from_resource_id] ?? 0;
    if (fromAmount <= 0) continue;
    const grant = Math.round(fromAmount * conv.rate);
    const nextResources = { ...s.resources, [conv.from_resource_id]: 0 };
    const tentative = (nextResources[conv.to_resource_id] ?? 0) + grant;
    nextResources[conv.to_resource_id] = clampResource(
      conv.to_resource_id,
      tentative,
      { ...s, resources: nextResources },
      ctx.universe,
      ctx.content,
      ctx.progress,
    );
    s = { ...s, resources: nextResources };
  }
  return s;
}

function handleEndTurn(
  run: RunState,
  _oldLog: Intent[],
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  if (run.ongoing_event) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_state_transition',
      reason: 'event awaiting choice',
    });
  }

  // Apply end-of-turn resource conversions (e.g. unspent daylight → bonus stamina).
  const converted = applyEndTurnConversions(run, ctx);

  // Evaluate end_condition against the post-conversion state.
  const condCtx = buildConditionContext(converted, ctx.progress, ctx);
  const endByCondition =
    ctx.universe.turn.end_condition && evaluateCondition(ctx.universe.turn.end_condition, condCtx);
  const endByTurn = converted.current_turn >= ctx.universe.turn.total_turns;

  if (endByCondition || endByTurn) {
    const result = resolveRunEnd(converted, ctx.progress, newLog, ctx);
    return ok(result.session, result.progress);
  }

  let s: RunState = {
    ...converted,
    current_turn: converted.current_turn + 1,
    current_location_id: ctx.universe.starting_location_id,
    deferred_notifications: [],
  };
  let p = ctx.progress;

  const ts = turnStartSequence(s, p, ctx);
  s = ts.state;
  p = ts.progress;

  return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
}

function handlePurchaseItem(
  run: RunState,
  intent: Extract<Intent, { kind: 'purchase_item' }>,
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  const location = ctx.content.locations.get(run.current_location_id);
  if (!location?.shop_id) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: 'no shop at current location',
    });
  }
  const shop = ctx.content.shops.get(location.shop_id);
  if (!shop) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'shop',
      id: location.shop_id,
    });
  }
  const listing = shop.listings.find((l) => l.item_id === intent.item_id);
  if (!listing) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: `item ${intent.item_id} not in shop ${shop.id}`,
    });
  }

  // Listing availability
  const condCtx = buildConditionContext(run, ctx.progress, ctx);
  if (listing.availability && !evaluateCondition(listing.availability, condCtx)) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'condition_failed',
      condition_path: 'shop_listing.availability',
    });
  }

  // Item lookup + loadout-only rejection (engine-level rule)
  const item = ctx.content.items.get(intent.item_id);
  if (!item) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'item',
      id: intent.item_id,
    });
  }
  if (item.activation.kind === 'loadout') {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: 'shops cannot sell loadout items',
    });
  }
  // Unique conflict check
  if (item.unique && run.in_run_inventory.some((e) => e.item_id === intent.item_id)) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: 'already_have_unique_item',
    });
  }

  // Cost check
  const have = run.resources[listing.price.resource_id] ?? 0;
  if (have < listing.price.amount) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'resource_insufficient',
      resource_id: listing.price.resource_id,
      required: listing.price.amount,
      have,
    });
  }

  // Apply: deduct + grant
  let s = run;
  let p = ctx.progress;
  const r1 = applyEffect(
    s,
    p,
    { kind: 'resource_add', resource_id: listing.price.resource_id, amount: -listing.price.amount },
    buildEffectContext(ctx),
  );
  s = r1.state;
  p = r1.progress;
  const r2 = applyEffect(
    s,
    p,
    { kind: 'item_grant', item_id: intent.item_id },
    buildEffectContext(ctx),
  );
  s = r2.state;
  p = r2.progress;

  return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
}

function handleUseItem(
  run: RunState,
  intent: Extract<Intent, { kind: 'use_item' }>,
  newLog: Intent[],
  ctx: ReducerContext,
): ReducerResult {
  const inventory_entry = run.in_run_inventory.find((e) => e.item_id === intent.item_id);
  if (!inventory_entry) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: `item ${intent.item_id} not in inventory`,
    });
  }
  const item = ctx.content.items.get(intent.item_id);
  if (!item) {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'content_not_found',
      ref_type: 'item',
      id: intent.item_id,
    });
  }
  if (item.activation.kind !== 'consumable') {
    return fail({ kind: 'in_run', run, intent_log: newLog }, ctx.progress, {
      code: 'invalid_intent',
      reason: `item ${intent.item_id} is not consumable`,
    });
  }

  // Apply: effects + consume
  let s = run;
  let p = ctx.progress;
  const fx = applyEffects(s, p, item.activation.effects, buildEffectContext(ctx));
  s = fx.state;
  p = fx.progress;
  const consumed = applyEffect(
    s,
    p,
    { kind: 'item_consume', item_id: intent.item_id },
    buildEffectContext(ctx),
  );
  s = consumed.state;
  p = consumed.progress;

  return ok({ kind: 'in_run', run: s, intent_log: newLog }, p);
}

// ---------- Run-ended dispatch ----------

function reduceRunEnded(
  session: Extract<SessionState, { kind: 'run_ended' }>,
  intent: Intent,
  ctx: ReducerContext,
): ReducerResult {
  if (intent.kind === 'abandon_run') {
    return ok({ kind: 'main_menu' }, ctx.progress);
  }
  return fail(session, ctx.progress, {
    code: 'invalid_state_transition',
    reason: `${intent.kind} not valid in run_ended`,
  });
}

// ---------- Helpers for harnesses ----------

/** Create a fresh main_menu session state. */
export function makeMainMenuSession(): SessionState {
  return { kind: 'main_menu' };
}

/** Engine API: transition main_menu -> pre_run. Not an Intent. */
export function startNewRun(): Extract<SessionState, { kind: 'pre_run' }> {
  return { kind: 'pre_run', selections: emptyPreRunSelections(), intent_log: [] };
}

/** Engine API: transition run_ended -> main_menu. Not an Intent. */
export function toMainMenu(): SessionState {
  return { kind: 'main_menu' };
}

/** Initial PlayerProgress for first-time players. */
export function makeFreshProgress(universeId: string): PlayerProgress {
  return {
    unlocked_achievements: [],
    unlocked_item_library: [],
    unlocked_endings: [],
    events_seen_ever: [],
    tried_protagonist_ids: [],
    run_history: [],
    universe_completion: {
      [universeId]: {
        total_endings: 0,
        unlocked_endings: [],
        total_items: 0,
        unlocked_items: [],
        total_achievements: 0,
        unlocked_achievements: [],
      },
    },
    schema_version: 1,
  };
}

/** Re-export Universe type pass-through (consumers may need it). */
export type { Universe };
