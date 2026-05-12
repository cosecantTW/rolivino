/**
 * InRunShell — VN-style stage for the in_run session.
 *
 * Composition:
 *   - background image (current location or last scene's override)
 *   - HUD overlay (turn, phase, resources, end-turn / back buttons)
 *   - MapLayer with positioned location nodes (hidden during dialog playback)
 *   - PortraitLayer for the current speaker
 *   - DialogBox driven by either an ongoing event (engine-paused) or a transient
 *     queue of action result_scenes pushed by the local UI when an action with
 *     result_scenes resolves without pausing.
 *
 * Action loop:
 *   click location → ActionMenu modal → dispatch execute_action
 *   if action.result_scenes → enqueue transient scenes, render via DialogBox
 *   if engine paused on event → render event scenes via DialogBox
 *   end turn → dispatch end_turn (may transition to run_ended)
 */

import { useEffect, useMemo, useState } from 'react';
import { evaluateCondition } from '../../engine/condition';
import type { Action } from '../../types/action';
import type { Choice, Event, Scene } from '../../types/event';
import type { Intent, ReducerResult, SessionState } from '../../types/intent';
import type { Location } from '../../types/location';
import type { PlayerProgress } from '../../types/progress';
import type { UniverseBundle } from '../api';
import { useI18n } from '../i18n';
import { ActionMenu } from './inRun/ActionMenu';
import { CompanionPicker } from './inRun/CompanionPicker';
import { DialogBox } from './inRun/DialogBox';
import { Hud } from './inRun/Hud';
import { MapLayer } from './inRun/MapLayer';
import { PortraitLayer } from './inRun/PortraitLayer';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'in_run' }>;
  progress: PlayerProgress;
  dispatch: (intent: Intent) => ReducerResult;
  onMainMenu: () => void;
}

interface ActiveDialog {
  scenes: readonly Scene[];
  index: number;
  /** When set, choices replace the advance prompt on the last scene. */
  source: 'event' | 'action_result';
  eventId?: string;
}

export function InRunShell({ bundle, session, progress, dispatch, onMainMenu }: Props) {
  const { t } = useI18n();
  const run = session.run;

  // Modal state for action sub-menu and companion picker.
  const [pickedLocation, setPickedLocation] = useState<Location | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    action: Action;
    location: Location;
  } | null>(null);

  // Active dialog playback (event or action result_scenes).
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);

  // Sync dialog with engine-paused event whenever ongoing_event changes.
  const ongoingEventId = run.ongoing_event?.event_id;
  const events = bundle.content.events;
  useEffect(() => {
    if (ongoingEventId) {
      const ev = events.get(ongoingEventId);
      if (ev && ev.scenes.length > 0) {
        setDialog({ scenes: ev.scenes, index: 0, source: 'event', eventId: ev.id });
      } else {
        setDialog(null);
      }
      return;
    }
    // No ongoing event: clear only event-source dialog; leave action_result dialog alone.
    setDialog((d) => (d && d.source === 'event' ? null : d));
  }, [ongoingEventId, events]);

  const ongoingEvent: Event | undefined = run.ongoing_event
    ? bundle.content.events.get(run.ongoing_event.event_id)
    : undefined;

  function advanceDialog() {
    setDialog((d) => {
      if (!d) return null;
      if (d.index < d.scenes.length - 1) return { ...d, index: d.index + 1 };
      // Last scene reached: action_result simply ends; event waits for choice.
      if (d.source === 'action_result') return null;
      return d;
    });
  }

  function handleChoice(choiceId: string) {
    if (!dialog || dialog.source !== 'event' || !ongoingEvent) return;
    const result = dispatch({
      kind: 'select_choice',
      event_id: ongoingEvent.id,
      choice_id: choiceId,
    });
    if (result.ok) {
      // ongoing_event might be cleared, or a branch_to_event_id might re-pause.
      // The effect synced to run.ongoing_event will refresh the dialog.
    }
  }

  function handleLocationClick(loc: Location) {
    if (dialog) return; // ignore map while dialog is up
    setPickedLocation(loc);
  }

  function executeAction(action: Action, location: Location, companionIds: string[]) {
    const result = dispatch({
      kind: 'execute_action',
      action_id: action.id,
      location_id: location.id,
      ...(companionIds.length > 0 ? { companion_character_ids: companionIds } : {}),
    });
    setPickedLocation(null);
    setPendingAction(null);
    if (result.ok && action.result_scenes && action.result_scenes.length > 0) {
      // Only enqueue if engine didn't immediately pause on a new event (the event has priority).
      if (!('run' in result.session) || !result.session.run.ongoing_event) {
        setDialog({ scenes: action.result_scenes, index: 0, source: 'action_result' });
      }
    }
  }

  function handleActionPick(action: Action) {
    if (!pickedLocation) return;
    if (action.prompts_companion) {
      setPendingAction({ action, location: pickedLocation });
      setPickedLocation(null);
      return;
    }
    executeAction(action, pickedLocation, []);
  }

  function handleEndTurn() {
    if (dialog) return;
    dispatch({ kind: 'end_turn' });
  }

  // Background source: current scene background_override > current location bg.
  const currentScene = dialog ? dialog.scenes[dialog.index] : undefined;
  const currentLocation = bundle.content.locations.get(run.current_location_id);
  const backgroundPath =
    currentScene?.background_override ?? currentLocation?.background_image ?? '';
  const backgroundUrl = backgroundPath
    ? `/content/${encodeURIComponent(bundle.manifest.id)}/${backgroundPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : '';

  // Choices to render in dialog when on the last event scene.
  const choicesForDialog = useMemo(() => {
    if (!dialog || dialog.source !== 'event' || !ongoingEvent) return undefined;
    if (dialog.index < dialog.scenes.length - 1) return undefined;
    const condCtx = {
      state: run,
      progress,
      universe: bundle.universe,
      content: bundle.content,
    };
    return (ongoingEvent.choices ?? []).map((choice: Choice) => {
      const available = !choice.requires || evaluateCondition(choice.requires, condCtx);
      return { choice, available };
    });
  }, [dialog, ongoingEvent, run, progress, bundle]);

  const canEndTurn = !dialog && !pickedLocation && !pendingAction;

  return (
    <div className="rl-stage">
      <div
        className={`rl-stage__bg ${dialog ? 'rl-stage__bg--dim' : ''}`}
        style={backgroundUrl ? { backgroundImage: `url("${backgroundUrl}")` } : undefined}
      />
      <Hud
        bundle={bundle}
        run={run}
        canEndTurn={canEndTurn}
        onEndTurn={handleEndTurn}
        onMainMenu={onMainMenu}
      />
      {!dialog && (
        <MapLayer bundle={bundle} run={run} progress={progress} onSelect={handleLocationClick} />
      )}
      {dialog && currentScene && (
        <>
          <PortraitLayer
            bundle={bundle}
            characterId={currentScene.speaker}
            portraitState={currentScene.portrait_state}
          />
          <DialogBox
            bundle={bundle}
            scene={currentScene}
            isLast={dialog.index >= dialog.scenes.length - 1}
            choices={choicesForDialog}
            onAdvance={advanceDialog}
            onChoice={handleChoice}
          />
        </>
      )}
      {pickedLocation && !dialog && !pendingAction && (
        <ActionMenu
          bundle={bundle}
          run={run}
          progress={progress}
          location={pickedLocation}
          onPick={handleActionPick}
          onClose={() => setPickedLocation(null)}
        />
      )}
      {pendingAction && !dialog && (
        <CompanionPicker
          bundle={bundle}
          run={run}
          progress={progress}
          action={pendingAction.action}
          onConfirm={(ids) => executeAction(pendingAction.action, pendingAction.location, ids)}
          onCancel={() => setPendingAction(null)}
        />
      )}
      {t.length === 0 /* unused placeholder to satisfy lint */ && null}
    </div>
  );
}
