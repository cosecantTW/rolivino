/**
 * RunState — full state of a single in-progress run.
 * Reset entirely between runs; all in-run accumulations live here.
 * See docs/content_authoring.md and docs/runtime_flow.md for semantics.
 */

/** A single personality impact recorded in the sliding window. */
export interface PersonalityImpact {
  axis_id: string;
  amount: number;
  turn: number;
}

/** Resource modifier stacked from items / events / pre-run setup. */
export interface ResourceModifier {
  resource_id: string;
  kind: 'max' | 'per_turn';
  delta: number;
  /** Turn at which this modifier expires (after end of this turn). Undefined persists for run. */
  expires_at_turn_end?: number;
}

/** A single item slot in the in-run inventory. */
export interface InventoryEntry {
  item_id: string;
  quantity: number;
}

/** Per-turn record of a single executed action. */
export interface ActionLogEntry {
  turn: number;
  location_id: string;
  action_id: string;
  /** Companion character ids if this was a co-op action. */
  companion_character_ids?: string[];
}

/** A queued notification awaiting turn-end batch display. */
export interface DeferredNotification {
  kind: 'achievement_unlocked' | 'item_unlocked' | 'item_granted' | 'skill_threshold' | 'custom';
  /** Achievement id, item id, skill id, etc. */
  ref_id: string;
  turn: number;
}

/** Mutable state of a single run. Persisted as a single autosave slot. */
export interface RunState {
  universe_id: string;
  /** Universe content version at run start. Used for migration and replay determinism. */
  content_version: number;
  active_protagonist_id: string;

  current_turn: number;
  current_location_id: string;
  /** Last action executed this turn (cleared at turn start). */
  last_action_id?: string;

  /** Sliding window of recent personality impacts. Length capped at universe.constants.personality_window_size. */
  personality_history: PersonalityImpact[];
  /** Cached weighted aggregate of personality_history. Recomputed on every push. */
  personality_vector: Record<string, number>;

  skills: Record<string, number>;
  relationships: Record<string, number>;
  reputations: Record<string, number>;

  resources: Record<string, number>;
  resource_modifiers: ResourceModifier[];

  flags: Record<string, boolean>;

  /** Items selected at pre-run loadout. Immutable for the duration of the run. */
  loadout_item_ids: string[];
  /** Items acquired during the run (shop / event). */
  in_run_inventory: InventoryEntry[];

  /** Events triggered this run, in order. */
  triggered_events: string[];
  /** Per-event firing counts (used by max_occurrences_per_run). */
  event_occurrence_counts: Record<string, number>;
  /** Events queued by queue_event effect; drained in next event scan. */
  pending_event_queue: string[];

  /** Achievements unlocked this run (subset of PlayerProgress.unlocked_achievements). */
  achieved_in_run: string[];
  /** Notifications batched until turn-end summary card. */
  deferred_notifications: DeferredNotification[];

  /** Per-turn ordered log of executed actions. Used for run-end summary and replay. */
  action_log: ActionLogEntry[];

  /** Mulberry32 RNG seed state. Mutated deterministically on each random roll. */
  rng_state: number;
}
