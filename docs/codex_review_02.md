# Codex Review 02 — Repo Recheck After Phase A/B Work

Date: 2026-05-06

I rechecked the current repo after the other agent's updates. Several concerns from my first `codex_review_02.md` are now resolved:

- `Universe.starting_location_id` exists in `src/types/universe.ts`.
- `engine_design.md` has been rewritten around the current type contracts.
- `content_authoring.md` now documents the no-first-class-Intel decision, item gating rules, arc metadata, custom handler governance, and extension points.
- Companion effects, shops, arc metadata, and content snapshot hashes are now reflected in `src/types/*`.

I still have the following concerns before calling the engine contract locked.

## 1. Reducer Error Shape Is Still Undefined

`docs/runtime_flow.md` repeatedly says invalid intents return `error` and leave state unchanged. The current reducer type is still:

```ts
export type Reducer = (
  session: SessionState,
  intent: Intent,
  ctx: ReducerContext
) => { session: SessionState; progress: PlayerProgress };
```

That cannot represent validation errors except by throwing, no-oping silently, or using an out-of-band channel. This is a real implementation fork risk.

Recommendation:

```ts
export type ReducerResult =
  | { ok: true; session: SessionState; progress: PlayerProgress }
  | { ok: false; error: EngineError; session: SessionState; progress: PlayerProgress };
```

Even if UI later hides errors, tests and hostile-intent fuzzing need typed failures.

## 2. Replay Determinism Still Needs Initial Seed Provenance

`runtime_flow.md` says:

- `rng_state = (從 system entropy seed)` at run start
- replay requires "same initial seed + same intent_log + same content snapshot"

But `RunHistoryEntry` stores `intent_log` and `content_snapshot_hash`, not the initial seed. `RunState.rng_state` is the mutated current state, not enough to reconstruct from run start unless the initial value is also preserved somewhere.

Recommendation: add `initial_rng_seed` to `RunState` and `RunHistoryEntry`, or make the initial seed deterministic from explicit replay inputs. Without this, random event replay can drift even with matching content hashes.

## 3. Choice-Bearing Forced Events Need Resumable Scan Semantics

`runtime_flow.md` says forced events:

- are sorted by event id
- fire each in order
- state after one affects later forced events
- if an event has choices, set `ongoing_event` and return

That leaves a gap: after the player resolves the choice, does the engine resume the remaining forced scan, skip to natural scan, or return to map?

This matters because ritual events will often have choices. If `ev_001_orientation` pauses, and `ev_002_phase_notice` also matches, the contract must say whether `ev_002` still fires after the choice.

Recommendation: introduce a resumable event-scan cursor in state, or simplify the rule: once a choice-bearing event pauses a scan, the rest of that scan is abandoned. Either is valid, but the current text implies both "all forced fire" and "return on choice".

## 4. Companion Effects Need Context Rules Beyond `action_log[-1]`

The response says `relationship_add_companions` applies to `RunState.action_log[-1].companion_character_ids`. That is fine for `Action.effects`, but ambiguous for:

- `Choice.effects` in an event triggered by a companion action
- `Event.outcomes` after a companion action
- queued events
- later natural events in the same turn

Recommendation: define a transient `EffectContext` with `selected_companion_ids?: string[]`, and specify which resolver paths carry it. Content lint should reject `_companions` effects where no companion context exists.

## 5. `time_slots` Still Leaks Into Runtime Flow

`runtime_flow.md` says after an action:

```text
檢查 time_slots > 0 → 回 player view（map）
若 time_slots == 0 → UI 提示「結束本回合」
```

There is no `time_slots` type field, and the engine is supposed to avoid setting-specific resource names. Recursive College may use time slots, but the engine should not.

Recommendation: either remove this automatic check and let UI/resource display handle it, or add a universe-level `primary_turn_resource_id` / resource tag so "can still act" is data-defined.

## 6. Loadout Item Rule Conflicts With Existing Condition Expressiveness

`content_authoring.md` now says loadout items must not gate story:

- `item_in_loadout` in `Choice.requires` / `Event.trigger` is forbidden
- only dialogue dressing may reference loadout

That is a reasonable product rule, but the current schema still exposes `Condition.item_in_loadout` everywhere `Condition` is accepted. Also, the current `Scene` model has no conditional scene variant, so "dialogue dressing only" is not directly expressible except by making separate events or choices, which the rule forbids for gating.

Recommendation:

- keep `item_in_loadout` if needed, but make lint enforce the allowed contexts
- add a concrete non-gating way to express dialogue variants, or remove the "dialogue variant" exception until the scene model supports it
- document that `item_in_loadout` in ending/achievement triggers is also forbidden or explicitly allowed

## 7. Passive Item Effects Need Derived-State Semantics

`runtime_flow.md` says passive item effects are active while the item is in inventory and activation conditions pass. But `Effect` is modeled as mutations: `resource_max_modifier`, `resource_per_turn_modifier`, `skill_add`, etc.

For passive items, repeatedly "applying" effects can duplicate modifiers or re-add one-shot effects. The item docs say passive effects "should be modifier-style", but the type allows any `Effect[]`.

Recommendation:

- restrict passive item effects at schema/lint level to modifier-style effects only, or
- define passive effects as derived overlays, not reducer mutations

Without that, passive item behavior will be easy to implement incorrectly.

## 8. Mid-Run Content Mismatch UX Is Internally Inconsistent

`runtime_flow.md` says hash mismatch on autosave load:

- reject loading
- UI says the save "must be completed or discarded"
- player may choose abandon

If loading is rejected, the player cannot complete the run. So the actual policy is "discard only" unless old content snapshots are retained.

Recommendation: choose one:

- v1 simple policy: hash mismatch means active run must be discarded
- better UX: retain old content snapshot and allow active run to finish against it

The current wording promises both.

## 9. Shop Lifecycle Rules Are Still Too Loose

`Shop` exists and purchase flow is described, but item lifecycle constraints are still open:

- Can shops sell loadout items?
- Can shops unlock cross-run library items?
- Are purchased passive/consumable items always `in_run_inventory`?
- What happens if the player buys the same unique item twice?
- Does `Item.default_price` still matter when `ShopListing.price` exists?

Recommendation for v1: shops only grant in-run passive/consumable inventory; loadout library unlocks only come from achievements/endings. That keeps cross-run progression separate from in-run economy.

## 10. Event ID Ordering Needs Authoring Governance If Priority Stays Rejected

I accept the response's decision not to add `Event.priority`. But event id ordering is now control flow, not just naming.

Recommendation: add naming conventions to `content_authoring.md`, for example:

- `ev_000_...` for global rituals
- `ev_100_<arc>_...` for route events
- `ev_900_random_...` for filler

Otherwise a harmless rename can change runtime behavior.

## Bottom Line

The broad architecture now looks much stronger than when I wrote the first review. The remaining issues are mostly precision around reducer behavior and lintable authoring rules.

I would patch these before reducer implementation:

1. typed reducer error result
2. initial RNG seed persistence
3. forced-event scan pause/resume rule
4. companion effect context
5. remove or data-define `time_slots`
6. lintable `item_in_loadout` restrictions
7. passive item effect restrictions
8. explicit hash-mismatch UX
9. shop item lifecycle rules
10. event-id ordering convention
