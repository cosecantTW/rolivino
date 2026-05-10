# Codex Review 03 — NotebookLM Research Follow-up

Date: 2026-05-07

Source: `docs/NotebookLM_research.md`

## Executive Summary

The research doc is useful as a pressure test, but it mixes good engine ideas with recommendations that conflict with rolivino's accepted constraints.

Keep rolivino's current anchors:

- pure-function reducer + deterministic replay
- no runtime LLM / no runtime AI API
- no player-facing rollback / save-scum
- React + Zustand + Vite + Bun stack
- content as structured data with dev-time AI assistance

The strongest research-derived changes are not a stack rewrite. They are:

1. add stronger storylet tooling around events
2. add role/dynamic-casting metadata for reusable storylets
3. make pre-action randomness an explicit authoring principle
4. improve causality tracking for run summaries and year-end narration
5. add asset pipeline and accessibility requirements earlier
6. clarify which "AI integration" belongs in dev tooling, not runtime

## Adopt Now

### 1. Treat `Event` as the engine's "Storylet"

The research doc's modular storylet model maps almost directly to rolivino's current `Event`:

- `Event.trigger` = prerequisites / guard clauses
- `once_per_run`, `once_per_save`, `max_occurrences_per_run` = repetition controls
- `arc_id`, `sequence_index`, `tags` = storylet organization
- `effects`, `outcomes`, flags = causality updates

No new top-level `Storylet` type is needed for v1. The docs should explicitly say: "rolivino calls storylets `Event`."

Implementation proposal:

- Update `engine_design.md` and `content_authoring.md` with a "Storylet = Event" section.
- Add content lint warnings for weak storylets:
  - random events without location / phase context
  - events with only `turn_in_range` and no other prerequisite
  - once-per-run events missing arc/tag metadata
  - route events without guard clauses such as `flag_not_set` or `event_seen_this_run`

### 2. Add Optional Dynamic Casting Metadata

The research doc's dynamic casting is valuable for reusable narrative events: a storylet can need "mentor", "rival", "trusted companion", or "romance candidate" without hardcoding a character id.

Current rolivino content mostly hardcodes `character_id`, which is fine for hand-authored route events. But generic filler, party events, and future non-campus universes would benefit from dynamic role assignment.

Implementation proposal for v1.5, not v1 blocker:

```ts
export interface CastRole {
  role_id: string;
  candidates?: Condition;
  score_formula?: {
    relationships?: Record<string, number>;
    reputations?: Record<string, number>;
    skills?: Record<string, number>;
    tag_bonuses?: Record<string, number>;
    custom?: { formula_id: string; args?: Record<string, unknown> };
  };
  exclude_tags?: string[];
}

export interface Event {
  cast_roles?: CastRole[];
}
```

Runtime would resolve `cast_roles` before scene playback and expose role bindings to scenes/effects. This should not replace normal character-specific events; it is for reusable systemic storylets.

Action item: create an ADR before implementation because role binding affects scenes, effects, replay, and content lint.

### 3. Prefer Pre-action Randomness Over Post-action Luck

The research doc's "pre-action luck" point fits rolivino well. Players should see the meaningful random setup before choosing, rather than choose and then be punished by hidden rolls.

Good rolivino examples:

- random daily rumor appears, then player chooses where to go
- available companions vary by day, then player picks an action
- weather/resource modifier is revealed at turn start
- event trigger randomness happens before player selects among event choices

Risky patterns:

- player chooses "confess" and hidden RNG decides success
- player spends scarce resources and unseen roll nullifies the action
- relationship gain is randomly reduced after the choice

Implementation proposal:

- Add `content_authoring.md` rule: randomness should set context before choices; avoid hidden post-choice success rolls.
- Add optional future `TurnModifier` / `DailySituation` content type if recurring pre-action random contexts become common.
- For v1, use forced/natural events at turn-start to reveal context rather than adding a new type.

### 4. Add Causality Notes For Better Run Summaries

The research doc's "story sifting" idea is too simulation-heavy for v1, but the lightweight version is valuable: track why important state changed so year-end summaries can tell a coherent story.

Current `action_log` and `event_log` are enough for replay, but they do not summarize causality. A year-end ceremony may need "you became close to Liora because you helped with ledgers and trusted her with the charm", not just final relationship values.

Implementation proposal:

```ts
export interface CausalityNote {
  turn: number;
  source: { kind: 'action' | 'event' | 'choice' | 'effect'; id: string };
  tags: string[];
  refs?: Record<string, string>;
  summary?: LocalizedString;
}

RunState.causality_notes: CausalityNote[];
```

Content-facing version:

```ts
Effect =
  | ...
  | { kind: 'add_causality_note'; tags: string[]; summary?: LocalizedString; refs?: Record<string, string> }
```

This is optional for v1, but I recommend adding it before building the year-end ceremony. It supports run cards, Journal, streamer summaries, and future aggregate analytics without runtime AI.

### 5. Add Asset Pipeline Requirements To Roadmap

The research doc over-prescribes specific formats, but the general point is correct: a web VN needs asset discipline early.

Do not adopt `.pak` as a v1 requirement. Vite already gives hashed static assets and code splitting. A custom `.pak` format adds tooling cost before there is a measured need.

Do adopt:

- source asset exclusion from production builds
- generated asset manifest
- image compression in CI or release script
- audio format policy
- max asset size budgets
- content lint checking referenced assets exist

Implementation proposal:

- Add `docs/asset_pipeline.md`.
- Add release checklist:
  - no `.psd`, `.tiff`, `.wav`, `.flac`, `.kra`, `.clip` in production artifact
  - prefer WebP/AVIF for large backgrounds where browser support is acceptable
  - use PNG only where alpha/UI sharpness matters
  - use OGG/Opus for audio loops and voice if audio ships
  - enforce per-file and total-content size budgets

### 6. Bring Accessibility Into Engine Primitives Earlier

The research doc's accessibility section is directly relevant. Some suggestions are product/UI work, but the engine should provide content fields and UI hooks.

Adopt:

- reduced-motion / disable shake / disable flashing settings
- text size, line height, textbox opacity, contrast settings
- keyboard-first navigation
- self-voicing / TTS-friendly text extraction
- alt text for portraits/backgrounds when visual state matters

Implementation proposal:

- Add optional `alt` / `accessibility_label` fields:

```ts
Scene.portrait_alt?: LocalizedString;
Scene.background_alt?: LocalizedString;
Character.portrait_alts?: Record<string, LocalizedString>;
Location.background_alt?: LocalizedString;
```

- Add `AccessibilitySettings` in UI state, not `RunState` because it does not affect game logic.
- Add content lint: if a scene uses `portrait_state` with emotional meaning, missing alt text warns.

## Adapt Later

### 7. Writer-friendly DSL, But Not Instead Of JSON Yet

The research doc argues raw JSON is too burdensome for writers. That is true once content volume grows. But JSON/Zod should remain the canonical compiled format because it is deterministic, lintable, and engine-friendly.

Recommended direction:

- v1: author JSON/YAML directly with templates and lint.
- v1.5: add a small authoring DSL that compiles to the same JSON schema.

Example DSL target:

```text
event ev_liora_010_ledgers arc=liora sequence=10
trigger and:
  last_action_was sort_guild_ledgers
  flag_not_set liora_ledgers_seen

liora sharp: Most people see numbers and think they are boring.

choice ask_names:
  text: Ask about the names in the margins.
  effect relationship_add char_liora +8
  effect personality_impact ethic -3
```

Action item: do not build this before reducer/content-lint exists. Build it only after the canonical JSON schema stabilizes.

### 8. Alibi Generation As Dev-time Content Expansion

Runtime alibi generation conflicts with no-runtime-LLM and deterministic content. But the idea can be adapted as dev-time tooling:

- define lightweight background NPC seeds
- generate optional "alibi cards" during development
- compile approved alibis into static content

This keeps the benefit, avoids runtime cost, and preserves replay determinism.

Action item: add to AI pipeline backlog as "background NPC expansion generator", not engine runtime.

### 9. Theme Similarity Filter For Dev-time Content QA

The research doc proposes a runtime sentence-similarity model to avoid repetitive AI output. Do not run this in player runtime. Use it in dev tooling.

Implementation proposal:

- dev CLI computes embeddings for event summaries/dialogue
- flags near-duplicate storylets above a configurable threshold
- clusters events by theme/tag so humans can prune repetition

Do not hardcode the research doc's 73% threshold. Tune per corpus.

## Reject For rolivino v1

### 10. Runtime LLM / Real-time AI API

Reject. This directly conflicts with ADR-003.

Reasons:

- cost and API-key risk
- network dependency
- unstable output
- replay nondeterminism
- moderation and safety surface
- incompatible with static hosting goal

If runtime AI is ever revisited, it should be a separate experimental mode with backend proxy, cache, moderation, and generated-output snapshotting. It should not be in the core engine.

### 11. Player Rollback / Back Button

Reject for player runtime. This conflicts with ADR-001 and Recursive College's roguelike purity.

Keep:

- dev replay/time-travel tools
- read-only logs or year-end summaries if desired

Do not add:

- player-facing rewind
- save slots
- rollback to reselect choices

### 12. Rust/Tauri/Lua/Wasm Stack Rewrite

Reject for now. The accepted stack is Bun + React + Zustand + Vite. A Rust/Tauri/Lua architecture is a different product.

Potential future use of Wasm should be evidence-driven:

- content hashing if JS is too slow
- image/audio processing in dev tools
- very large content query acceleration

Do not introduce Wasm for "complex RNG" now; Mulberry32 and event scans are not likely to be the bottleneck.

### 13. Mandatory `.pak` Packaging

Reject as v1 requirement. It is premature and not idiomatic for Vite static web deployment.

Use manifests, hashed assets, compression, and build exclusions first. Reconsider bundle packing only after measuring loading problems with real content volume.

## Design Changes Proposed

### A. Add `ReducerResult` / `EngineError`

This was already raised in review 02 and becomes more important with hostile-intent fuzzing and content validation.

```ts
export interface EngineError {
  code: string;
  message: string;
  intent?: Intent;
  details?: Record<string, unknown>;
}
```

Use typed errors for invalid action, missing content id, insufficient resource, invalid choice, shop unavailable, and content hash mismatch.

### B. Add Seed Provenance

Add:

```ts
RunState.initial_rng_seed: number;
RunHistoryEntry.initial_rng_seed: number;
```

or a replay envelope that stores the seed alongside `intent_log`. This closes the replay gap identified in review 02.

### C. Add Optional `CausalityNote`

Start small. This does not need a simulation engine.

Use it for:

- year-end ceremony
- run card export
- journal summaries
- future aggregate stats
- "why did this ending happen?" explanation

### D. Add Event Role Casting As v1.5 ADR

Do not block reducer implementation. But create an ADR to decide whether `cast_roles` belongs in core event schema, because it will matter for party-based or larger cast games.

### E. Add Asset and Accessibility Docs Before Web UI

Create:

- `docs/asset_pipeline.md`
- `docs/accessibility_primitives.md`

These should become engine-level docs because every universe benefits.

## Implementation Proposal

### Phase 0 — Contract Fixes Before Reducer

1. Add typed `ReducerResult` and `EngineError`.
2. Store initial RNG seed for replay.
3. Resolve choice-bearing event scan pause/resume semantics.
4. Define companion effect context.
5. Remove or data-define `time_slots` in `runtime_flow.md`.
6. Clarify passive item effects as derived modifiers or lint-restricted modifiers.

### Phase 1 — Content Lint Rules

1. Validate all ID references.
2. Enforce no active personality gating.
3. Enforce loadout item non-gating rule.
4. Warn on storylets with weak prerequisites.
5. Warn on random events missing contextual location/phase conditions.
6. Enforce custom handler registration.
7. Enforce event id ordering convention if priority stays rejected.
8. Validate asset paths and block source asset leakage.

### Phase 2 — Dev-time AI Pipeline

1. Generate event drafts from templates.
2. Generate character voice cards and check consistency.
3. Generate image prompts from style anchors.
4. Run similarity/duplicate checks on event summaries.
5. Generate background NPC alibi cards as static content, if needed.

No runtime model calls.

### Phase 3 — Web UI / Accessibility

1. Implement settings for text size, line height, textbox opacity, contrast.
2. Implement reduced motion and no-flash safety toggles.
3. Add keyboard navigation and focus management.
4. Add TTS-friendly text extraction.
5. Add alt text fields and lint warnings.

### Phase 4 — Later Systemic Expansion

1. Add dynamic casting if the second or third universe needs reusable party storylets.
2. Add causality-note-based run summary if year-end ceremony needs stronger explanation.
3. Add authoring DSL after JSON schemas stabilize.
4. Measure asset loading before considering `.pak` or Wasm.

## Action Items

### P0

- Add `ReducerResult` / `EngineError` to `src/types/intent.ts`.
- Add seed provenance to `RunState` and `RunHistoryEntry`.
- Update `runtime_flow.md` for seed, reducer errors, event-scan pause/resume, companion context, and `time_slots`.
- Decide whether passive item effects are lint-restricted or derived overlays.

### P1

- Add `docs/asset_pipeline.md`.
- Add `docs/accessibility_primitives.md`.
- Add `content_authoring.md` section: "Event as Storylet".
- Add `content_authoring.md` section: "Pre-action randomness".
- Add event id ordering convention if no `Event.priority`.

### P2

- Design `CausalityNote` and decide whether it is v1 or v1.5.
- Draft ADR for dynamic casting / role-bound storylets.
- Add dev-time similarity check to AI pipeline backlog.
- Add background NPC alibi generation to AI pipeline backlog.

## Final Recommendation

Use the research doc as a menu, not a blueprint. The parts that improve rolivino are mostly authoring discipline, tooling, accessibility, and content-system expressiveness. The parts that would turn rolivino into a different engine are runtime AI, rollback, Lua scripting, Rust/Tauri, mandatory Wasm, and `.pak` packaging.

The engine should stay deterministic and static-runtime. Make it more systemic through better storylet metadata, causality notes, content lint, and dev-time generation tools.
