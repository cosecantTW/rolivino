/**
 * PlayerProgress — meta-level state persisting across all runs.
 * Independent persistence layer separate from the SessionState autosave.
 */

import type { Intent } from './intent';

/** Summary of a completed run, kept in run_history. */
export interface RunHistoryEntry {
  run_id: string;
  universe_id: string;
  protagonist_id: string;
  started_at: number; // Unix epoch ms (real-world wall clock)
  completed_at: number;
  ending_id: string;
  /** Final personality vector at run end. */
  final_personality: Record<string, number>;
  /** Final skill values at run end. */
  final_skills: Record<string, number>;
  /** Achievements unlocked during this run. */
  achievements_in_run: string[];
  /** Loadout items the player brought into this run. */
  loadout_item_ids: string[];
  /** SHA-256 hash of ContentLibrary that this run was played against; replay aborts if hash mismatches current content. */
  content_snapshot_hash: string;
  /** Initial Mulberry32 seed at run start. Required for byte-equal replay. */
  initial_rng_seed: number;
  /** Full intent log for this run; enables exact replay of any past run. */
  intent_log: Intent[];
  /** Cached key choice summaries derived from intent_log + content for fast Journal display. */
  key_choice_summaries?: { turn: number; event_id: string; choice_id: string }[];
}

/** Per-universe completion progress. */
export interface UniverseCompletion {
  total_endings: number;
  unlocked_endings: string[];
  total_items: number;
  unlocked_items: string[];
  total_achievements: number;
  unlocked_achievements: string[];
}

/** Cross-run persistent state. */
export interface PlayerProgress {
  /** All achievements ever unlocked across all runs. */
  unlocked_achievements: string[];

  /** All items ever unlocked into the loadout library. */
  unlocked_item_library: string[];

  /** All endings ever resolved. */
  unlocked_endings: string[];

  /** Cache of event ids ever fired across all runs. Updated at run-end from current run's event_log. */
  events_seen_ever: string[];

  /** Protagonist ids the player has tried at least once. */
  tried_protagonist_ids: string[];

  /** Ordered history of completed runs (newest at end). */
  run_history: RunHistoryEntry[];

  /** Per-universe completion stats. Keyed by universe_id. */
  universe_completion: Record<string, UniverseCompletion>;

  /** Current locked theme id (if player chose to lock; otherwise undefined and ThemeResolver picks). */
  locked_theme_id?: string;

  /** Schema version for save migration. */
  schema_version: number;
}
