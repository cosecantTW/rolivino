/**
 * Universe — root type defining a game world's rules.
 * See docs/content_authoring.md for design principles.
 */

/** Player-facing string. v1 uses plain string; future locale form: { 'zh-TW': '...', 'en': '...' }. */
export type LocalizedString = string | Record<string, string>;

/** A bipolar personality axis. Values range -100 to +100. */
export interface PersonalityDimension {
  axis_id: string;
  pole_negative_label: LocalizedString;
  pole_positive_label: LocalizedString;
  initial_value: number;
}

/** An accumulating skill (academic, athletic, etc.). Resets each run. */
export interface SkillType {
  id: string;
  label: LocalizedString;
  description?: LocalizedString;
  initial_value: number;
  max?: number;
}

/** A reputation circle (group/faction the player has standing with). */
export interface ReputationCircle {
  id: string;
  name: LocalizedString;
}

/**
 * Resource taxonomy. Drives UI rendering and end-of-turn semantics.
 *  - 'time'      : AP-style per-turn budget. **At most one per universe.** Bar with color.
 *                  end_turn_conversions consume from this resource only.
 *  - 'bounded'   : HP / MP / Stamina-style. Has max. Bar with color.
 *  - 'unbounded' : Money / points / score. No max declared (engine clamps to an internal
 *                  hard cap to avoid overflow). UI renders the value only, no bar.
 *
 * When omitted, defaults to 'bounded' if max is set, else 'unbounded'. Content authors
 * should mark the time resource explicitly.
 */
export type ResourceKind = 'time' | 'bounded' | 'unbounded';

/** A consumable resource (time, stamina, money, etc.). per_turn_amount and max are base values; items can modify them. */
export interface ResourceType {
  id: string;
  label: LocalizedString;
  per_turn_amount: number;
  max?: number;
  /** Classification — see ResourceKind. */
  kind?: ResourceKind;
  /** Bar color (CSS color string). Falls back to a built-in palette keyed by id. */
  color?: string;
}

/** End-of-turn resource conversion rule. See Universe.turn.end_turn_conversions. */
export interface EndTurnConversion {
  /** Resource that gets fully drained at end-of-turn. */
  from_resource_id: string;
  /** Resource that receives the converted amount, clamped to its effective max. */
  to_resource_id: string;
  /** Multiplier: 1 unit of `from` becomes `rate` units of `to` (rounded). */
  rate: number;
}

/** A named turn range (e.g. orientation week, finals week). */
export interface PhaseMarker {
  id: string;
  name: LocalizedString;
  from: number;
  to: number;
}

/** Maps a numeric value to a player-facing descriptor band. */
export interface DescriptorBand {
  from: number;
  label: LocalizedString;
}

/** A trajectory-keyed CSS token palette. Engine swaps at year-end. */
export interface Theme {
  id: string;
  display_name: LocalizedString;
  tokens: Record<string, string>;
}

/**
 * Optional VN presentation knobs surfaced as CSS custom properties.
 * Engine never reads these; only the web client uses them to compose layout.
 * Each value maps to a `--rolivino-<kebab>` custom property on :root.
 */
export interface UiLayout {
  /** Position of the dialog box overlay. Default 'bottom'. */
  dialog_box_position?: 'bottom' | 'right';
  /** Horizontal anchor of the speaker portrait. Default 'center'. */
  portrait_anchor?: 'left' | 'center' | 'right';
  /** Scale factor for the portrait sprite. Default 1. */
  portrait_scale?: number;
  /** Optional font family override for body text (CSS font-family value). */
  font_body?: string;
  /** Optional font family override for headings (CSS font-family value). */
  font_heading?: string;
  /** Optional CSS injected verbatim at the bottom of :root scope. Sandboxed by browser. */
  custom_css?: string;
}

/** A single step in the pre-run setup sequence. */
export type PreRunSetupStep =
  | { kind: 'select_protagonist' }
  | {
      kind: 'discrete_choice';
      step_id: string;
      title: LocalizedString;
      description?: LocalizedString;
      options: DiscreteChoiceOption[];
    }
  | { kind: 'select_items'; max_slots: number }
  | { kind: 'departure_confirmation' };

/** A single option within a discrete_choice setup step. */
export interface DiscreteChoiceOption {
  id: string;
  label: LocalizedString;
  description?: LocalizedString;
  effects?: PreRunEffect[];
}

/** Subset of Effect available at pre-run setup time. */
export type PreRunEffect =
  | { kind: 'resource_per_turn_modifier'; resource_id: string; delta: number }
  | { kind: 'resource_starting_modifier'; resource_id: string; delta: number }
  | { kind: 'skill_starting_modifier'; skill_id: string; delta: number }
  | { kind: 'reputation_starting_modifier'; circle_id: string; delta: number }
  | { kind: 'set_flag'; flag: string };

export interface Universe {
  id: string;
  name: LocalizedString;
  description: LocalizedString;

  schema_version: number;
  content_version: number;

  turn: {
    unit_label: LocalizedString;
    /** Hard cap; serves as ceiling when end_condition is set. */
    total_turns: number;
    /** Optional early run-end predicate; engine evaluates at end_turn. Used by agent universes for variable-length runs. */
    end_condition?: import('./condition').Condition;
    /** Phase used for any turn not covered by a phase_marker. */
    default_phase: { id: string; name: LocalizedString };
    /** Sparse markers; need not cover every turn. */
    phase_markers: PhaseMarker[];
    /**
     * Resource conversions applied at end_turn before the turn advances.
     * For each rule, all remaining `from` resource is converted to `to` resource
     * at `rate` (1 unit of `from` becomes `rate` units of `to`, rounded), and
     * `from` is zeroed. Conversions run in declared order before the standard
     * refill in turn-start sequence. Engine applies regardless of player intent;
     * UI may surface a confirmation when a conversion would actually fire.
     */
    end_turn_conversions?: EndTurnConversion[];
  };

  personality_dimensions: PersonalityDimension[];
  skill_types: SkillType[];
  reputation_circles: ReputationCircle[];
  resource_types: ResourceType[];

  constants: {
    /** Resistance multiplier when impact is in the same direction as current value (0..1). Higher = more sticky. */
    personality_resistance_along: number;
    /** Resistance multiplier when impact opposes current value (0..1). Should exceed personality_resistance_along. */
    personality_resistance_against: number;
  };

  pre_run_setup_steps: PreRunSetupStep[];

  /** Location id where the player begins each new run. */
  starting_location_id: string;

  /** Numeric → text descriptor mappings for player-facing display. */
  descriptors: {
    skill: DescriptorBand[];
    relationship: DescriptorBand[];
    reputation: DescriptorBand[];
  };

  /** Trajectory-keyed theme palettes. Must include "default". */
  themes: Record<string, Theme>;

  /** Optional VN presentation knobs (dialog/portrait positioning, custom CSS). */
  ui_layout?: UiLayout;
}
