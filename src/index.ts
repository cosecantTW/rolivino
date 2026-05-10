/**
 * rolivino — public type exports.
 * Implementation modules (reducer, resolvers, content lint) export from this barrel.
 */

export type { Achievement } from './types/achievement';
export type { Action } from './types/action';
export type { Character, ReactionRule } from './types/character';
export type { Condition } from './types/condition';
export type { ContentLibrary } from './types/content';
export type { Effect } from './types/effect';
export type { Ending, ScoreFormula } from './types/ending';
export type { Choice, Event, Scene } from './types/event';
export type {
  EngineError,
  Intent,
  PreRunSelections,
  Reducer,
  ReducerContext,
  ReducerResult,
  SessionState,
} from './types/intent';
export type { Item, ItemActivation, PassiveEffect } from './types/item';
export type { Location } from './types/location';
export type {
  PlayerProgress,
  RunHistoryEntry,
  UniverseCompletion,
} from './types/progress';
export type {
  ActionLogEntry,
  DeferredNotification,
  EventLogEntry,
  InventoryEntry,
  ResourceModifier,
  RunState,
} from './types/runstate';
export type { Shop, ShopListing } from './types/shop';
export type {
  DescriptorBand,
  DiscreteChoiceOption,
  LocalizedString,
  PersonalityDimension,
  PhaseMarker,
  PreRunEffect,
  PreRunSetupStep,
  ReputationCircle,
  ResourceType,
  SkillType,
  Theme,
  Universe,
} from './types/universe';
