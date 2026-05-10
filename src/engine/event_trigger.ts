/**
 * EventTriggerResolver — pure event eligibility filter + sort.
 * Probability rolls and abandon-on-pause logic happen in the reducer; this module is read-only.
 */

import type { ContentLibrary } from '../types/content';
import type { Event } from '../types/event';
import type { PlayerProgress } from '../types/progress';
import type { RunState } from '../types/runstate';
import { type ConditionContext, evaluateCondition } from './condition';

/** Whether this event has fired already this run (for once_per_run and max_occurrences). */
function hasReachedFiringLimit(event: Event, state: RunState): boolean {
  const count = state.event_occurrence_counts[event.id] ?? 0;
  if (event.once_per_run && count >= 1) return true;
  if (event.max_occurrences_per_run !== undefined && count >= event.max_occurrences_per_run) {
    return true;
  }
  return false;
}

/** Whether this event has fired in any prior run (for once_per_save). */
function hasFiredEver(event: Event, progress: PlayerProgress): boolean {
  return progress.events_seen_ever.includes(event.id);
}

/** Filter all events by eligibility predicate (forced match + trigger + repetition limits). Sort by id ascending. */
export function eligibleEvents(ctx: ConditionContext, options: { forcedOnly: boolean }): Event[] {
  const { state, progress, content } = ctx;
  const result: Event[] = [];

  for (const event of content.events.values()) {
    const isForced = event.forced === true;
    if (options.forcedOnly !== isForced) continue;

    if (event.once_per_save && hasFiredEver(event, progress)) continue;
    if (hasReachedFiringLimit(event, state)) continue;

    if (!evaluateCondition(event.trigger, ctx)) continue;

    result.push(event);
  }

  return result.sort((a, b) => a.id.localeCompare(b.id));
}

/** Resolve a queued event id to its Event, if it exists in the library. */
export function resolveQueuedEvent(eventId: string, content: ContentLibrary): Event | undefined {
  return content.events.get(eventId);
}
