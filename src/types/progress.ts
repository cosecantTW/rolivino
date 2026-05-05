/**
 * PlayerProgress — meta-level state persisting across all runs.
 * Forward-declared here; full definition in stage 9.
 */
export interface PlayerProgress {
  unlocked_achievements: string[];
  unlocked_item_library: string[];
  // Additional fields (run_history, ending_codex, universe_completion, etc.) defined in stage 9.
}
