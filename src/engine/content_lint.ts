/**
 * Deep content lint — recursive id reference checks plus authoring-style rules.
 * Complements content_loader.crossRefCheck (which only covers top-level references).
 *
 * Rules:
 *   - Recursive Condition / Effect id reference resolution (axis, skill, circle, resource,
 *     character, location, action, item, event, achievement).
 *   - Personality must stay passive: warns on personality_in_range used as a gate
 *     (Action.availability / Choice.requires / Event.trigger / Achievement.unlock_conditions).
 *     Allowed inside Character.reaction_rules[].when and Ending.trigger.
 *   - Loadout items must not carry story-gating effects (flag_set/flag_clear/item_grant/
 *     item_consume/queue_event/unlock_item).
 *   - Companion-targeted effects (relationship_*_companions) require an Action
 *     with prompts_companion=true; flagged when used elsewhere.
 *   - Event id naming convention: events should start with "ev_" (soft warning, opt-in).
 *   - Shop listings cannot reference loadout items; price.resource_id must exist.
 *   - Optional asset path existence check when assetRoot is provided.
 *   - Custom predicate/effect/score handler ids are surfaced as info diagnostics
 *     so harness authors register them.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Condition } from '../types/condition';
import type { ContentLibrary } from '../types/content';
import type { Effect } from '../types/effect';
import type { Universe } from '../types/universe';
import type { LoadDiagnostic } from './content_loader';

export interface LintOptions {
  /** If set, lint verifies that referenced asset paths exist under this directory. */
  assetRoot?: string;
  /** If true, warn when event ids do not start with "ev_". Default false. */
  enforceEventNaming?: boolean;
}

interface IdSets {
  axes: Set<string>;
  skills: Set<string>;
  circles: Set<string>;
  resources: Set<string>;
  phases: Set<string>;
  characters: Set<string>;
  protagonists: Set<string>;
  locations: Set<string>;
  actions: Set<string>;
  items: Set<string>;
  events: Set<string>;
  achievements: Set<string>;
}

interface LintState {
  diagnostics: LoadDiagnostic[];
  ids: IdSets;
  options: LintOptions;
  /** Custom ids accumulated by category. */
  custom: { predicates: Set<string>; effects: Set<string>; scoreFormulas: Set<string> };
  content: ContentLibrary;
  universe: Universe;
}

function buildIdSets(universe: Universe, content: ContentLibrary): IdSets {
  const phases = new Set<string>([universe.turn.default_phase.id]);
  for (const pm of universe.turn.phase_markers) phases.add(pm.id);
  const protagonists = new Set<string>();
  for (const c of content.characters.values()) {
    if (c.is_protagonist) protagonists.add(c.id);
  }
  return {
    axes: new Set(universe.personality_dimensions.map((d) => d.axis_id)),
    skills: new Set(universe.skill_types.map((s) => s.id)),
    circles: new Set(universe.reputation_circles.map((c) => c.id)),
    resources: new Set(universe.resource_types.map((r) => r.id)),
    phases,
    characters: new Set(content.characters.keys()),
    protagonists,
    locations: new Set(content.locations.keys()),
    actions: new Set(content.actions.keys()),
    items: new Set(content.items.keys()),
    events: new Set(content.events.keys()),
    achievements: new Set(content.achievements.keys()),
  };
}

function err(state: LintState, source: string, message: string): void {
  state.diagnostics.push({ severity: 'error', source, message });
}

function warn(state: LintState, source: string, message: string): void {
  state.diagnostics.push({ severity: 'warning', source, message });
}

// ---------- Condition / Effect recursive walkers ----------

interface WalkContext {
  /** Where this condition lives. Used to drive personality-gating rule. */
  position:
    | 'event_trigger'
    | 'choice_requires'
    | 'action_availability'
    | 'character_availability'
    | 'character_reaction'
    | 'location_discoverability'
    | 'achievement_unlock'
    | 'ending_trigger'
    | 'shop_listing_availability'
    | 'item_activation_condition'
    | 'universe_end_condition';
  source: string;
}

function walkCondition(state: LintState, cond: Condition, ctx: WalkContext): void {
  switch (cond.type) {
    case 'and':
    case 'or':
      for (const c of cond.conditions) walkCondition(state, c, ctx);
      return;
    case 'not':
      walkCondition(state, cond.condition, ctx);
      return;
    case 'phase':
      if (!state.ids.phases.has(cond.phase_id))
        err(state, ctx.source, `phase id "${cond.phase_id}" not found`);
      return;
    case 'personality_in_range': {
      if (!state.ids.axes.has(cond.axis_id))
        err(state, ctx.source, `personality axis_id "${cond.axis_id}" not found`);
      // Passive-only rule
      const gatingPositions: WalkContext['position'][] = [
        'event_trigger',
        'choice_requires',
        'action_availability',
        'achievement_unlock',
      ];
      if (gatingPositions.includes(ctx.position)) {
        warn(
          state,
          ctx.source,
          `personality_in_range used in ${ctx.position}; personality should remain passive (reaction_rules / ending_trigger) instead of gating content`,
        );
      }
      return;
    }
    case 'skill_in_range':
      if (!state.ids.skills.has(cond.skill_id))
        err(state, ctx.source, `skill_id "${cond.skill_id}" not found`);
      return;
    case 'relationship_in_range':
      if (!state.ids.characters.has(cond.character_id))
        err(state, ctx.source, `relationship character_id "${cond.character_id}" not found`);
      return;
    case 'reputation_in_range':
      if (!state.ids.circles.has(cond.circle_id))
        err(state, ctx.source, `reputation circle_id "${cond.circle_id}" not found`);
      return;
    case 'resource_in_range':
      if (!state.ids.resources.has(cond.resource_id))
        err(state, ctx.source, `resource_id "${cond.resource_id}" not found`);
      return;
    case 'at_location':
      if (!state.ids.locations.has(cond.location_id))
        err(state, ctx.source, `location_id "${cond.location_id}" not found`);
      return;
    case 'last_action_was':
      if (!state.ids.actions.has(cond.action_id))
        err(state, ctx.source, `action_id "${cond.action_id}" not found`);
      return;
    case 'last_companion_was':
      if (!state.ids.characters.has(cond.character_id))
        err(state, ctx.source, `companion character_id "${cond.character_id}" not found`);
      return;
    case 'protagonist_is':
      if (!state.ids.protagonists.has(cond.protagonist_id))
        err(
          state,
          ctx.source,
          `protagonist_is "${cond.protagonist_id}" not found among is_protagonist characters`,
        );
      return;
    case 'event_seen_this_run':
    case 'event_seen_ever':
      if (!state.ids.events.has(cond.event_id))
        err(state, ctx.source, `event_id "${cond.event_id}" not found`);
      return;
    case 'achievement_unlocked':
      if (!state.ids.achievements.has(cond.achievement_id))
        err(state, ctx.source, `achievement_id "${cond.achievement_id}" not found`);
      return;
    case 'item_in_loadout':
    case 'item_in_inventory':
      if (!state.ids.items.has(cond.item_id))
        err(state, ctx.source, `item_id "${cond.item_id}" not found`);
      return;
    case 'custom':
      state.custom.predicates.add(cond.predicate_id);
      return;
    case 'turn_in_range':
    case 'flag_set':
    case 'flag_not_set':
    case 'at_location_with_tag':
    case 'runs_completed_in_range':
    case 'protagonist_gender_is':
    case 'protagonist_age_in_range':
      return;
  }
}

interface EffectWalkContext {
  /** Where this effect array lives. */
  position:
    | 'event_outcomes'
    | 'choice_effects'
    | 'action_effects'
    | 'achievement_rewards'
    | 'ending_rewards'
    | 'item_loadout_effects'
    | 'item_consumable_effects'
    | 'item_passive_effects';
  source: string;
  /** Action.prompts_companion when position === 'action_effects'. */
  hostActionPromptsCompanion?: boolean;
}

function walkEffect(state: LintState, eff: Effect, ctx: EffectWalkContext): void {
  switch (eff.kind) {
    case 'resource_add':
    case 'resource_set':
    case 'resource_max_modifier':
    case 'resource_per_turn_modifier':
      if (!state.ids.resources.has(eff.resource_id))
        err(state, ctx.source, `resource_id "${eff.resource_id}" not found`);
      return;
    case 'personality_impact':
      if (!state.ids.axes.has(eff.axis_id))
        err(state, ctx.source, `personality axis_id "${eff.axis_id}" not found`);
      return;
    case 'skill_add':
    case 'skill_set':
      if (!state.ids.skills.has(eff.skill_id))
        err(state, ctx.source, `skill_id "${eff.skill_id}" not found`);
      return;
    case 'reputation_add':
    case 'reputation_set':
      if (!state.ids.circles.has(eff.circle_id))
        err(state, ctx.source, `reputation circle_id "${eff.circle_id}" not found`);
      return;
    case 'relationship_add':
    case 'relationship_set':
      if (!state.ids.characters.has(eff.character_id))
        err(state, ctx.source, `relationship character_id "${eff.character_id}" not found`);
      return;
    case 'relationship_add_companions':
    case 'relationship_set_companions': {
      if (ctx.position === 'action_effects') {
        if (!ctx.hostActionPromptsCompanion) {
          warn(
            state,
            ctx.source,
            `${eff.kind} used in action.effects but host action does not set prompts_companion=true`,
          );
        }
      } else {
        warn(
          state,
          ctx.source,
          `${eff.kind} used in ${ctx.position}; companion-targeted effects typically require an action with prompts_companion=true`,
        );
      }
      return;
    }
    case 'item_grant':
    case 'item_consume':
    case 'unlock_item':
      if (!state.ids.items.has(eff.item_id))
        err(state, ctx.source, `item_id "${eff.item_id}" not found`);
      // Loadout gating restriction
      if (ctx.position === 'item_loadout_effects') {
        warn(
          state,
          ctx.source,
          `loadout item effect "${eff.kind}" introduces story gating; loadout items should provide mechanical buffs only`,
        );
      }
      return;
    case 'queue_event':
      if (!state.ids.events.has(eff.event_id))
        err(state, ctx.source, `queue_event event_id "${eff.event_id}" not found`);
      if (ctx.position === 'item_loadout_effects') {
        warn(
          state,
          ctx.source,
          `loadout item effect "queue_event" introduces story gating; loadout items should provide mechanical buffs only`,
        );
      }
      return;
    case 'flag_set':
    case 'flag_clear':
      if (ctx.position === 'item_loadout_effects') {
        warn(
          state,
          ctx.source,
          `loadout item effect "${eff.kind}" introduces story gating; loadout items should provide mechanical buffs only`,
        );
      }
      return;
    case 'custom':
      state.custom.effects.add(eff.effect_id);
      return;
  }
}

function walkEffects(
  state: LintState,
  effects: Effect[] | undefined,
  ctx: EffectWalkContext,
): void {
  if (!effects) return;
  for (const e of effects) walkEffect(state, e, ctx);
}

// ---------- Asset path checks ----------

function checkAsset(
  state: LintState,
  source: string,
  path: string | undefined,
  fieldName: string,
): void {
  if (!path) return;
  if (!state.options.assetRoot) return;
  const abs = join(state.options.assetRoot, path);
  if (!existsSync(abs)) {
    err(
      state,
      source,
      `${fieldName} asset path "${path}" does not exist under ${state.options.assetRoot}`,
    );
  }
}

function checkSceneRefs(
  state: LintState,
  scene: { speaker?: string; portrait_state?: string; background_override?: string },
  source: string,
): void {
  if (scene.speaker && scene.speaker !== 'narrator') {
    const char = state.content.characters.get(scene.speaker);
    if (!char) {
      err(state, source, `speaker "${scene.speaker}" not a known character or "narrator"`);
    } else if (scene.portrait_state && !(scene.portrait_state in char.portraits)) {
      err(
        state,
        source,
        `portrait_state "${scene.portrait_state}" not in character "${scene.speaker}".portraits`,
      );
    }
  }
  checkAsset(state, source, scene.background_override, 'background_override');
}

// ---------- Main lint entry ----------

export function lintContent(
  universe: Universe,
  content: ContentLibrary,
  options: LintOptions = {},
): LoadDiagnostic[] {
  const state: LintState = {
    diagnostics: [],
    ids: buildIdSets(universe, content),
    options,
    custom: {
      predicates: new Set<string>(),
      effects: new Set<string>(),
      scoreFormulas: new Set<string>(),
    },
    content,
    universe,
  };

  // Universe.turn.end_condition
  if (universe.turn.end_condition) {
    walkCondition(state, universe.turn.end_condition, {
      position: 'universe_end_condition',
      source: 'universe.json [turn.end_condition]',
    });
  }

  // Universe.pre_run_setup_steps[].discrete_choice options' PreRunEffects
  for (const step of universe.pre_run_setup_steps) {
    if (step.kind !== 'discrete_choice') continue;
    for (const opt of step.options) {
      for (const e of opt.effects ?? []) {
        if (e.kind === 'resource_per_turn_modifier' || e.kind === 'resource_starting_modifier') {
          if (!state.ids.resources.has(e.resource_id))
            err(
              state,
              `universe.json [pre_run_setup_steps:${step.step_id}/${opt.id}]`,
              `resource_id "${e.resource_id}" not found`,
            );
        } else if (e.kind === 'skill_starting_modifier') {
          if (!state.ids.skills.has(e.skill_id))
            err(
              state,
              `universe.json [pre_run_setup_steps:${step.step_id}/${opt.id}]`,
              `skill_id "${e.skill_id}" not found`,
            );
        } else if (e.kind === 'reputation_starting_modifier') {
          if (!state.ids.circles.has(e.circle_id))
            err(
              state,
              `universe.json [pre_run_setup_steps:${step.step_id}/${opt.id}]`,
              `circle_id "${e.circle_id}" not found`,
            );
        }
      }
    }
  }

  // Events
  for (const ev of content.events.values()) {
    const src = `events/${ev.id}.json`;
    if (options.enforceEventNaming && !ev.id.startsWith('ev_')) {
      warn(state, src, `event id "${ev.id}" does not follow "ev_" naming convention`);
    }
    walkCondition(state, ev.trigger, { position: 'event_trigger', source: `${src} [trigger]` });
    for (const choice of ev.choices ?? []) {
      if (choice.requires) {
        walkCondition(state, choice.requires, {
          position: 'choice_requires',
          source: `${src} [choice ${choice.id}.requires]`,
        });
      }
      walkEffects(state, choice.effects, {
        position: 'choice_effects',
        source: `${src} [choice ${choice.id}.effects]`,
      });
    }
    walkEffects(state, ev.outcomes, { position: 'event_outcomes', source: `${src} [outcomes]` });

    // Scene speaker + portrait_state + asset paths
    for (let i = 0; i < ev.scenes.length; i++) {
      const sc = ev.scenes[i];
      if (!sc) continue;
      const scSrc = `${src} [scene ${i}]`;
      checkSceneRefs(state, sc, scSrc);
    }
  }

  // Characters
  for (const c of content.characters.values()) {
    const src = `characters/${c.id}.json`;
    if (c.availability) {
      walkCondition(state, c.availability, {
        position: 'character_availability',
        source: `${src} [availability]`,
      });
    }
    for (let i = 0; i < (c.reaction_rules ?? []).length; i++) {
      const rule = c.reaction_rules?.[i];
      if (!rule) continue;
      walkCondition(state, rule.when, {
        position: 'character_reaction',
        source: `${src} [reaction_rules[${i}].when]`,
      });
    }
    for (const [k, v] of Object.entries(c.starting_relationships ?? {})) {
      if (!state.ids.characters.has(k))
        err(state, src, `starting_relationships references unknown character "${k}"`);
      void v;
    }
    for (const [k] of Object.entries(c.starting_reputations ?? {})) {
      if (!state.ids.circles.has(k))
        err(state, src, `starting_reputations references unknown circle "${k}"`);
    }
    for (const [k] of Object.entries(c.starting_skills ?? {})) {
      if (!state.ids.skills.has(k))
        err(state, src, `starting_skills references unknown skill "${k}"`);
    }
    for (const [k] of Object.entries(c.starting_personality_bias ?? {})) {
      if (!state.ids.axes.has(k))
        err(state, src, `starting_personality_bias references unknown axis "${k}"`);
    }
    for (const cid of c.affiliated_circles ?? []) {
      if (!state.ids.circles.has(cid))
        err(state, src, `affiliated_circles references unknown circle "${cid}"`);
    }
    for (const [k, p] of Object.entries(c.portraits)) {
      checkAsset(state, src, p, `portraits.${k}`);
    }
    if (!('neutral' in c.portraits)) {
      warn(state, src, `portraits is missing required "neutral" variant`);
    }
  }

  // Locations
  for (const loc of content.locations.values()) {
    const src = `locations/${loc.id}.json`;
    if (loc.discoverability) {
      walkCondition(state, loc.discoverability, {
        position: 'location_discoverability',
        source: `${src} [discoverability]`,
      });
    }
    checkAsset(state, src, loc.background_image, 'background_image');
  }

  // Actions
  for (const a of content.actions.values()) {
    const src = `actions/${a.id}.json`;
    if (a.availability) {
      walkCondition(state, a.availability, {
        position: 'action_availability',
        source: `${src} [availability]`,
      });
    }
    walkEffects(state, a.effects, {
      position: 'action_effects',
      source: `${src} [effects]`,
      hostActionPromptsCompanion: a.prompts_companion === true,
    });
    for (let i = 0; i < (a.result_scenes ?? []).length; i++) {
      const sc = a.result_scenes?.[i];
      if (!sc) continue;
      checkSceneRefs(state, sc, `${src} [result_scenes ${i}]`);
    }
    if (a.resource_costs) {
      for (const rid of Object.keys(a.resource_costs)) {
        if (!state.ids.resources.has(rid))
          err(state, src, `resource_costs references unknown resource "${rid}"`);
      }
    }
  }

  // Items
  for (const it of content.items.values()) {
    const src = `items/${it.id}.json`;
    if (it.activation.kind === 'loadout') {
      walkEffects(state, it.activation.effects, {
        position: 'item_loadout_effects',
        source: `${src} [activation.effects]`,
      });
    } else if (it.activation.kind === 'consumable') {
      walkEffects(state, it.activation.effects, {
        position: 'item_consumable_effects',
        source: `${src} [activation.effects]`,
      });
    } else if (it.activation.kind === 'passive') {
      // Passive effects are a constrained subset; validate resource_id only.
      for (const pe of it.activation.effects) {
        if (!state.ids.resources.has(pe.resource_id))
          err(
            state,
            `${src} [activation.effects]`,
            `passive effect resource_id "${pe.resource_id}" not found`,
          );
      }
      if (it.activation.activation_conditions) {
        walkCondition(state, it.activation.activation_conditions, {
          position: 'item_activation_condition',
          source: `${src} [activation.activation_conditions]`,
        });
      }
    }
    if (it.default_price && !state.ids.resources.has(it.default_price.resource_id)) {
      err(state, src, `default_price resource_id "${it.default_price.resource_id}" not found`);
    }
    checkAsset(state, src, it.icon, 'icon');
  }

  // Achievements
  for (const ach of content.achievements.values()) {
    const src = `achievements/${ach.id}.json`;
    walkCondition(state, ach.unlock_conditions, {
      position: 'achievement_unlock',
      source: `${src} [unlock_conditions]`,
    });
    walkEffects(state, ach.rewards, {
      position: 'achievement_rewards',
      source: `${src} [rewards]`,
    });
    checkAsset(state, src, ach.icon, 'icon');
  }

  // Endings
  for (const end of content.endings.values()) {
    const src = `endings/${end.id}.json`;
    walkCondition(state, end.trigger, {
      position: 'ending_trigger',
      source: `${src} [trigger]`,
    });
    walkEffects(state, end.rewards, { position: 'ending_rewards', source: `${src} [rewards]` });
    if (end.score_formula) {
      const f = end.score_formula;
      for (const k of Object.keys(f.personality ?? {})) {
        if (!state.ids.axes.has(k))
          err(state, src, `score_formula.personality unknown axis "${k}"`);
      }
      for (const k of Object.keys(f.skills ?? {})) {
        if (!state.ids.skills.has(k)) err(state, src, `score_formula.skills unknown skill "${k}"`);
      }
      for (const k of Object.keys(f.relationships ?? {})) {
        if (!state.ids.characters.has(k))
          err(state, src, `score_formula.relationships unknown character "${k}"`);
      }
      for (const k of Object.keys(f.reputations ?? {})) {
        if (!state.ids.circles.has(k))
          err(state, src, `score_formula.reputations unknown circle "${k}"`);
      }
      if (f.custom) state.custom.scoreFormulas.add(f.custom.formula_id);
    }
  }

  // Shops
  for (const shop of content.shops.values()) {
    const src = `shops/${shop.id}.json`;
    for (let i = 0; i < shop.listings.length; i++) {
      const l = shop.listings[i];
      if (!l) continue;
      const item = content.items.get(l.item_id);
      if (item && item.activation.kind === 'loadout') {
        err(
          state,
          src,
          `listing[${i}] item "${l.item_id}" is a loadout item; loadout items cannot be sold in shops`,
        );
      }
      if (!state.ids.resources.has(l.price.resource_id)) {
        err(state, src, `listing[${i}] price.resource_id "${l.price.resource_id}" not found`);
      }
      if (l.availability) {
        walkCondition(state, l.availability, {
          position: 'shop_listing_availability',
          source: `${src} [listings[${i}].availability]`,
        });
      }
    }
  }

  // Resource taxonomy + end_turn_conversion rules.
  const timeResources = universe.resource_types.filter((r) => r.kind === 'time');
  if (timeResources.length > 1) {
    err(
      state,
      'universe.json [resource_types]',
      `at most one resource may have kind="time" (found ${timeResources.length}: ${timeResources
        .map((r) => r.id)
        .join(', ')})`,
    );
  }
  const timeResourceId = timeResources[0]?.id;
  for (const conv of universe.turn.end_turn_conversions ?? []) {
    if (!state.ids.resources.has(conv.from_resource_id)) {
      err(
        state,
        'universe.json [turn.end_turn_conversions]',
        `from_resource_id "${conv.from_resource_id}" not found`,
      );
    }
    if (!state.ids.resources.has(conv.to_resource_id)) {
      err(
        state,
        'universe.json [turn.end_turn_conversions]',
        `to_resource_id "${conv.to_resource_id}" not found`,
      );
    }
    if (timeResourceId && conv.from_resource_id !== timeResourceId) {
      warn(
        state,
        'universe.json [turn.end_turn_conversions]',
        `from_resource_id "${conv.from_resource_id}" is not the declared time resource ("${timeResourceId}"); conversions are typically driven by the time resource`,
      );
    }
    const toRes = universe.resource_types.find((r) => r.id === conv.to_resource_id);
    if (toRes && toRes.kind === 'unbounded') {
      warn(
        state,
        'universe.json [turn.end_turn_conversions]',
        `to_resource_id "${conv.to_resource_id}" is unbounded; conversions should target a bounded resource`,
      );
    }
  }

  // Surface custom handler ids so harness authors register them.
  const allCustom = [
    ...[...state.custom.predicates].map((id) => `predicate:${id}`),
    ...[...state.custom.effects].map((id) => `effect:${id}`),
    ...[...state.custom.scoreFormulas].map((id) => `score:${id}`),
  ];
  if (allCustom.length > 0) {
    state.diagnostics.push({
      severity: 'warning',
      source: 'custom-handlers',
      message: `content references ${allCustom.length} custom handler(s); harness must register: ${allCustom.join(', ')}`,
    });
  }

  return state.diagnostics;
}
