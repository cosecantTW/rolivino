/**
 * Intent — discrete player input that drives the engine forward.
 * Reducer applies one Intent at a time: (session, intent, ctx) -> newSession.
 * The full Intent log is the replay log; given the same content, replay is deterministic.
 * See docs/runtime_flow.md for the dispatch model.
 */

import type { ContentLibrary } from './content';
import type { PlayerProgress } from './progress';
import type { RunState } from './runstate';
import type { Universe } from './universe';

/** Player-initiated input. Discriminated by `kind`. */
export type Intent =
  | { kind: 'select_protagonist'; protagonist_id: string }
  | { kind: 'select_discrete_option'; step_id: string; option_id: string }
  | { kind: 'select_items'; item_ids: string[] }
  | { kind: 'confirm_departure'; initial_rng_seed: number }
  | { kind: 'move_to_location'; location_id: string }
  | {
      kind: 'execute_action';
      action_id: string;
      location_id: string;
      companion_character_ids?: string[];
    }
  | { kind: 'select_choice'; event_id: string; choice_id: string }
  | { kind: 'end_turn' }
  | { kind: 'purchase_item'; item_id: string }
  | { kind: 'use_item'; item_id: string }
  | { kind: 'abandon_run' };

/** Accumulating selections during the pre-run setup sequence. */
export interface PreRunSelections {
  protagonist_id?: string;
  /** step_id -> option_id chosen for discrete_choice steps. */
  discrete_choices: Record<string, string>;
  item_ids: string[];
  /** Index into universe.pre_run_setup_steps; advances after each setup intent. */
  current_step_index: number;
}

/**
 * Top-level engine session state.
 * Pre-run accumulates selections; in-run holds the live RunState; run-ended is a frozen snapshot.
 */
export type SessionState =
  | { kind: 'main_menu' }
  | { kind: 'pre_run'; selections: PreRunSelections; intent_log: Intent[] }
  | { kind: 'in_run'; run: RunState; intent_log: Intent[] }
  | {
      kind: 'run_ended';
      run: RunState;
      ending_id: string;
      intent_log: Intent[];
    };

/** Read-only context passed to every reducer call. Custom registries are typed in src/engine/types.ts. */
export interface ReducerContext {
  universe: Universe;
  content: ContentLibrary;
  progress: PlayerProgress;
  /** SHA-256 hash of canonical ContentLibrary; harness computes once at content load. */
  content_snapshot_hash: string;
  /** Optional registries for content-defined custom predicates / effects / score formulas. */
  customPredicates?: Record<
    string,
    (
      state: RunState,
      progress: PlayerProgress,
      args: Record<string, unknown> | undefined,
    ) => boolean
  >;
  customEffects?: Record<
    string,
    (
      state: RunState,
      progress: PlayerProgress,
      args: Record<string, unknown> | undefined,
    ) => { state: RunState; progress: PlayerProgress }
  >;
  customScoreHandlers?: Record<
    string,
    (state: RunState, progress: PlayerProgress, args: Record<string, unknown> | undefined) => number
  >;
}

/** Typed engine errors. State is unchanged when an intent fails; error tells the caller why. */
export type EngineError =
  | { code: 'invalid_intent'; reason: string }
  | { code: 'invalid_state_transition'; reason: string }
  | { code: 'condition_failed'; condition_path: string }
  | { code: 'resource_insufficient'; resource_id: string; required: number; have: number }
  | { code: 'content_not_found'; ref_type: string; id: string }
  | { code: 'content_validation_failed'; details: unknown }
  | { code: 'content_snapshot_mismatch'; expected: string; got: string }
  | { code: 'max_per_turn_exceeded'; action_id: string };

/** Reducer return value. State and progress unchanged when ok=false. */
export type ReducerResult =
  | { ok: true; session: SessionState; progress: PlayerProgress }
  | { ok: false; error: EngineError; session: SessionState; progress: PlayerProgress };

/** Reducer signature. Pure function: same inputs -> same outputs, no side effects. */
export type Reducer = (session: SessionState, intent: Intent, ctx: ReducerContext) => ReducerResult;
