/**
 * RunState — full state of a single in-progress run.
 * Reset entirely between runs; all in-run accumulations live here.
 * See docs/content_authoring.md and docs/runtime_flow.md for semantics.
 */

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

/** Per-event record of a fired event with player's choice (if any). */
export interface EventLogEntry {
  turn: number;
  event_id: string;
  /** Choice taken; undefined if event had no choices or was skipped through. */
  choice_id?: string;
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
  /** SHA-256 hash of canonical ContentLibrary at run start. Replay verification anchors here. */
  content_snapshot_hash: string;
  active_protagonist_id: string;

  current_turn: number;
  current_location_id: string;
  /** Last action executed this turn (cleared at turn start). */
  last_action_id?: string;

  /** Companion ids selected for the most recent execute_action this turn. Cleared at turn start. Resolves _companions effects. */
  current_action_companion_ids?: string[];

  /** Set when an event is mid-playback awaiting select_choice. Cleared once choice resolves. */
  ongoing_event?: { event_id: string };

  /**
   * Personality vector — single cached state per axis.
   * Updated by personality_impact effect using asymmetric-resistance blend (see PersonalityResolver).
   * No history retained: extreme positions are sticky by design (see content_authoring.md).
   */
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

  /** Ordered log of fired events with chosen options. Subsumes triggered_events. */
  event_log: EventLogEntry[];
  /** Per-event firing counts (used by once_per_run and max_occurrences_per_run). */
  event_occurrence_counts: Record<string, number>;
  /**
   * Events queued by queue_event effect.
   * FIFO drained at the start of each event scan; queued events fire unconditionally
   * (skip trigger evaluation; writer-asserted intent).
   */
  pending_event_queue: string[];

  /** Achievements unlocked this run (subset of PlayerProgress.unlocked_achievements). */
  achieved_in_run: string[];
  /** Notifications batched until turn-end summary card. Cleared after display. */
  deferred_notifications: DeferredNotification[];

  /** Per-turn ordered log of executed actions. Used for run-end summary and replay. */
  action_log: ActionLogEntry[];

  /** Initial Mulberry32 seed at run start. Replay reconstructs from this; never mutated. */
  initial_rng_seed: number;
  /** Mulberry32 RNG state. Mutated deterministically on each random roll. */
  rng_state: number;
}
