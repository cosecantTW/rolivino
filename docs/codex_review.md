# Codex Review — rolivino Engine Design

Date: 2026-05-06

## Executive Summary

The current design is directionally strong: the five-layer separation, pure reducer model, deterministic replay, data-defined universe rules, and dev-time-only AI boundary are exactly the right foundations for a roguelike visual-novel engine. The type contracts are already less campus-specific than the early design docs, which is good. They can plausibly support Recursive College and a second fantasy / sci-fi / workplace universe without rewriting the engine.

The main risk is not the high-level architecture. The risk is that several runtime semantics are still implicit or mismatched between docs and `src/types/*.ts`. If those semantics are left to implementation time, different agents will make incompatible assumptions about event resolution, companion effects, location movement, resources, shops, item gating, content migration, and cross-run unlocks. The engine can work, but it needs a tighter "runtime contract" before large-scale content generation begins.

## What Looks Solid

### 1. The five-layer model is the right abstraction

`Universe -> Content -> State -> Meta -> Mechanics` is clean and general. The current `Universe` type keeps setting-specific nouns out of the engine by modeling turn units, phases, personality axes, skills, reputation circles, resource types, setup steps, descriptors, and themes as data.

This should support:

- campus slice: weeks, classes, clubs, stamina, money
- isekai slice: days, guild ranks, mana, coin, party bonds
- sci-fi ship slice: cycles, departments, oxygen, authority, morale
- workplace slice: sprints, teams, political capital, focus

The important design win is that "school", "guild", "ship", and "company" can all be expressed as content libraries plus universe constants.

### 2. Pure reducer + intent log is a strong core

The `Reducer` signature and `SessionState` union are appropriate for:

- exact replay
- autosave-resume
- test fixtures from authored playthroughs
- deterministic random events via `rng_state`
- debugging AI-authored content regressions

This is especially important because rolivino will use lots of generated draft content. Determinism turns "a weird story path happened" into a reproducible test.

### 3. Passive personality gating is a good authoring rule

`content_authoring.md` correctly says personality should be a result of player choices, not an active gate on actions or choices. Keeping personality as passive world reaction supports the "psychological profile emerges from play" hook and avoids players reverse-engineering numeric axes.

This needs enforcement in the content linter because LLM-generated content will violate it unless blocked.

### 4. EndingResolver shape is viable

`Ending.trigger + priority + score_formula + trajectory_id` is a good base for the core retention loop. Priority handles true endings and major endings; scoring handles tie-breaks within a family; `trajectory_id` connects endings to dynamic themes without leaking run state mid-run.

### 5. Theme as engine primitive is justified

The theme mechanism is generic enough and the palette content is universe-owned. Keeping the switch at run-end preserves roguelike purity and prevents the UI from revealing hidden trajectory state.

## Blocking Design Gaps

### 1. Docs and types are drifting

The docs still describe older shapes that no longer match the current contracts:

- `engine_design.md` uses `trigger_conditions`, `priority`, inline choice impacts, and `outcomes.achievements_check`; `src/types/event.ts` uses `trigger`, `forced`, `probability`, `effects`, and no event priority.
- Early docs mention `intel_slots_per_run` and sliding-window personality history; current `Universe.constants` has asymmetric resistance and no Intel type.
- Recursive College docs still reference "Intel" heavily, but `ContentLibrary` has no `intel`, `rumor`, `codex_entry`, or exploration-map content type.
- `engine_design.md` says `Protagonist extends Character`; current code uses one `Character` type with optional protagonist fields.

Recommendation: treat `src/types/*.ts` as canonical and update `engine_design.md` to match. Otherwise every LLM agent will produce content against a different schema.

### 2. Event arbitration is underspecified

`Event` currently has `forced`, `probability`, `once_per_run`, `once_per_save`, and `max_occurrences_per_run`, but no explicit ordering field. The older docs mention `priority`, but the type no longer has it.

Questions that must be answered:

- If multiple forced events match at turn start, do all fire or only one?
- If multiple natural events match after an action, how many fire?
- Are queued events drained before forced events, before natural events, or immediately after the current event?
- How are random events sampled: first matching in file order, weighted among all matching, or roll each candidate?
- Is content file order stable across builds?

Recommendation: add an explicit event resolution contract. Either restore `priority` plus deterministic tie-break by id, or define phases such as `queued -> forced -> natural -> random` with exact max events per scan.

### 3. Companion actions cannot express companion-relative effects

`Action.prompts_companion` lets the UI ask for companion ids, and `RunState.last_companion_was` can be checked. But `Effect.relationship_add` requires a concrete `character_id`. The Recursive College vertical slice wants `relationship_add(companion) +5`; that is not representable in the current `Effect` union.

Recommendation: add one of:

- `{ kind: 'relationship_add_companions'; amount: number }`
- effect args that can reference execution context, e.g. `target: 'selected_companions' | { character_id: string }`
- a resolver-level action reward field separate from generic `Effect`

Without this, every companion action needs custom events or custom effects, which weakens the generic engine.

### 4. Location movement is not modeled as an intent

`execute_action` contains `location_id`, and `RunState` has `current_location_id`, but there is no `move_to_location` intent. This creates ambiguity:

- Does executing an action at any visible location teleport the player there?
- Can a player inspect locations without spending resources?
- Is movement itself free, an action, or a resource cost?
- What prevents executing an action at a location that is visible but not current?

Recommendation: decide whether the map model is "click location then choose action" or "current location plus movement". If movement has no cost, `current_location_id` may be derived from the last executed action and does not need to be a restrictive state field. If movement matters, add a movement intent and optional movement costs.

### 5. Turn lifecycle and resource refill rules are implicit

The type model has `per_turn_amount`, resource modifiers, `max`, `max_per_turn`, and `end_turn`, but docs do not define exact lifecycle:

- When do resources refill?
- Are resources clamped after effects?
- Can resources go negative?
- When do `this_turn` modifiers expire?
- Does `last_action_id` clear before or after forced turn-start events?
- Does `max_per_turn` count failed action attempts?

Recommendation: add `docs/runtime_flow.md` or update the current docs with a precise lifecycle sequence. The `runstate.ts` comment already references `docs/runtime_flow.md`, but that file does not exist.

### 6. Cross-run Intel is a product pillar but not yet a type

Recursive College's hook is "player remembers; protagonist does not", and cross-run Intel is repeatedly described as the strategic tool. Current `PlayerProgress` tracks achievements, items, endings, tried protagonists, and run history, but not Intel. `Universe.constants` also no longer has `intel_slots_per_run`.

This may be intentional if items replaced Intel, but the game docs still treat Intel as a core system. That decision needs to be made now.

Recommendation: either:

- add first-class `Intel` / `CodexEntry` content and `selected_intel_ids` in `RunState`, or
- explicitly demote Intel to items / achievements / journal summaries and update Recursive College docs.

My recommendation is to keep Intel first-class. It is not the same as a loadout item: Intel is player knowledge, not an in-world perk, and the "meta-layer does not enter diegesis" rule needs a clean data boundary.

### 7. Shop and purchase semantics are incomplete

`Intent.purchase_item` exists, and `Item.default_price` exists, but there is no shop inventory type, location-level sale list, purchase availability condition, or price override structure. This is enough for a global store, not enough for varied game designs.

Recommendation: add either:

- `Shop` content type, referenced by location/action, or
- `Location.shop?: { items: ShopListing[] }`

For many universes, shops are important: guild markets, vending machines, club booths, black-market contacts, office favors.

### 8. Content migrations and replay determinism need stronger version semantics

`Universe` has `schema_version` and `content_version`; `RunState` stores `content_version`. `RunHistoryEntry.intent_log` stores intents, but not the content snapshot hash. If old content changes, a historic intent log may no longer replay exactly.

Recommendation:

- store `content_snapshot_id` or hash in run history
- make replay tests pin the content snapshot
- distinguish schema migrations from content migrations
- define whether active autosaves can migrate mid-run or must finish under their original content snapshot

### 9. No structural model for event chains / arcs

The docs mention character story arcs and personality extremity arcs, but the current content library has only loose events plus flags. Flags can express arcs, but large authored universes will become hard to lint and visualize.

Recommendation: do not necessarily add a runtime-heavy `Arc` system yet, but add dev-time metadata:

- `Event.arc_id?: string`
- `Event.sequence_index?: number`
- `Event.tags?: string[]`

This helps content lint, graph visualization, LLM batching, and voice consistency checks without constraining runtime.

### 10. The custom predicate/effect escape hatch needs governance

`Condition.custom`, `Effect.custom`, and `ScoreFormula.custom` are useful, but they can become a backdoor for setting-specific engine code.

Recommendation: require every custom handler to be registered by universe id, documented, tested, and linted. Add a rule: custom handlers may encode mechanics, not setting nouns. For example, `has_any_relationship_above` is engine-worthy; `is_exam_week` is not.

## Questions For Other LLM Agents

Use these as review prompts.

1. Should `Intel` be first-class engine content, or should it be modeled through items, achievements, and journal entries?
2. Should event resolution fire one event per scan or all eligible events in a deterministic batch?
3. Does `Event` need `priority`, or can deterministic ordering by trigger phase and id carry enough content control?
4. What is the cleanest generic model for companion-targeted effects?
5. Should movement be free map selection, a first-class intent, or an action type?
6. Should shops be engine-level content, or should game-specific shops be implemented as actions/events?
7. How should active autosaves behave when `content_version` changes during a run?
8. Is `Character.reaction_rules` enough for dialogue variation, or does the event scene model need conditional scene blocks?
9. Do we need first-class `Arc` metadata for authoring and linting, even if runtime only sees events?
10. How much should `custom` handlers be allowed before the engine stops being universe-agnostic?

## Recommended Next Steps

1. Create `docs/runtime_flow.md` and make it the canonical reducer lifecycle contract.
2. Update `docs/engine_design.md` to match the current `src/types/*.ts`.
3. Decide the Intel question before Recursive College content generation starts.
4. Add event arbitration semantics: queue/forced/natural/random order, priority, and deterministic tie-breaks.
5. Add companion-relative effects or execution-context-aware effect targets.
6. Add content lint rules for active personality gating, dangling ids, event ordering, missing assets, and custom handler registration.
7. Add a 3-turn micro-universe fixture plus a full 18-turn vertical-slice fixture for replay tests.

## Verdict

The design can support the intended engine if the implicit runtime semantics are made explicit. The abstraction is good; the next risk is contract drift. Before producing hundreds of events, lock the canonical schema and runtime flow tightly enough that humans and LLM agents cannot accidentally write different games for different imagined engines.
