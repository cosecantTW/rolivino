/**
 * InRunShell — VN stage for the in_run session.
 *
 * Layout:
 *   - full-bleed background of the current location (or scene background_override)
 *   - top-left info plate (day, phase, location)
 *   - top-right system menu (abandon / save & exit)
 *   - bottom-left resource panel (portrait + resource bars)
 *   - bottom-right action panel (location actions + end-turn)
 *   - connection hotspots layered over the background
 *   - dialog box / portrait when an event pauses or an action emits result_scenes
 *
 * Bottom panels + hotspots fade out via the `data-dialog` attribute on .rl-stage when
 * a dialog is active so the dialogue keeps focus.
 */

import { useEffect, useMemo, useState } from 'react';
import { evaluateCondition } from '../../engine/condition';
import { effectiveMax } from '../../engine/resource';
import type { Action } from '../../types/action';
import type { Choice, Event, Scene } from '../../types/event';
import type { Intent, ReducerResult, SessionState } from '../../types/intent';
import type { PlayerProgress } from '../../types/progress';
import type { EndTurnConversion } from '../../types/universe';
import type { UniverseBundle } from '../api';
import { useI18n } from '../i18n';
import { useViewport } from '../useViewport';
import { ActionPanel } from './inRun/ActionPanel';
import { CompanionPicker } from './inRun/CompanionPicker';
import { DialogBox } from './inRun/DialogBox';
import { EndTurnConfirm } from './inRun/EndTurnConfirm';
import { LocationView } from './inRun/LocationView';
import { MobileInRunLayout, MobileSceneHotspots } from './inRun/MobileInRunLayout';
import { PortraitLayer } from './inRun/PortraitLayer';
import { ResourcePanel } from './inRun/ResourcePanel';
import { TopLeftInfo } from './inRun/TopLeftInfo';
import { TopRightMenu } from './inRun/TopRightMenu';

interface Props {
  bundle: UniverseBundle;
  session: Extract<SessionState, { kind: 'in_run' }>;
  progress: PlayerProgress;
  dispatch: (intent: Intent) => ReducerResult;
  onAbandon: () => void;
}

interface ActiveDialog {
  scenes: readonly Scene[];
  index: number;
  source: 'event' | 'action_result' | 'turn_transition';
  eventId?: string;
}

export function InRunShell({ bundle, session, progress, dispatch, onAbandon }: Props) {
  const { t, loc } = useI18n();
  const run = session.run;
  const currentLocation = bundle.content.locations.get(run.current_location_id);

  const [pendingAction, setPendingAction] = useState<{ action: Action; locationId: string } | null>(
    null,
  );
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [pendingEndTurn, setPendingEndTurn] = useState(false);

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
    setDialog((d) => (d && d.source === 'event' ? null : d));
  }, [ongoingEventId, events]);

  const ongoingEvent: Event | undefined = ongoingEventId ? events.get(ongoingEventId) : undefined;

  function advanceDialog() {
    setDialog((d) => {
      if (!d) return null;
      if (d.index < d.scenes.length - 1) return { ...d, index: d.index + 1 };
      if (d.source === 'action_result' || d.source === 'turn_transition') return null;
      return d;
    });
  }

  function handleChoice(choiceId: string) {
    if (!dialog || dialog.source !== 'event' || !ongoingEvent) return;
    dispatch({ kind: 'select_choice', event_id: ongoingEvent.id, choice_id: choiceId });
  }

  function executeAction(action: Action, locationId: string, companionIds: string[]) {
    const result = dispatch({
      kind: 'execute_action',
      action_id: action.id,
      location_id: locationId,
      ...(companionIds.length > 0 ? { companion_character_ids: companionIds } : {}),
    });
    setPendingAction(null);
    if (result.ok && action.result_scenes && action.result_scenes.length > 0) {
      if (!('run' in result.session) || !result.session.run.ongoing_event) {
        setDialog({ scenes: action.result_scenes, index: 0, source: 'action_result' });
      }
    }
  }

  function handleAction(action: Action) {
    if (!currentLocation) return;
    if (action.prompts_companion) {
      setPendingAction({ action, locationId: currentLocation.id });
      return;
    }
    executeAction(action, currentLocation.id, []);
  }

  function handleMove(toLocationId: string) {
    if (dialog || pendingAction) return;
    dispatch({ kind: 'move_to_location', location_id: toLocationId });
  }

  /**
   * Pre-compute end-of-turn conversions.
   *
   * Per the universe taxonomy: the **time resource** (ResourceType.kind === 'time')
   * drives the trigger. If it's at 0, end_turn doesn't prompt — there's nothing
   * left to convert. If it's > 0, we prompt the player and list every conversion
   * whose `from` is the time resource and whose `actualGain > 0`. Bounded targets
   * already at max are skipped from the display but still consume time on the
   * engine side.
   *
   * When no time resource is declared we fall back to the previous behaviour
   * (any conversion with from > 0 triggers).
   */
  const timeResource = bundle.universe.resource_types.find((r) => r.kind === 'time');
  const conversionEntries = (bundle.universe.turn.end_turn_conversions ?? [])
    .filter((conv) => (timeResource ? conv.from_resource_id === timeResource.id : true))
    .map((conv) => {
      const fromAmt = run.resources[conv.from_resource_id] ?? 0;
      if (fromAmt <= 0) return null;
      const toCurrent = run.resources[conv.to_resource_id] ?? 0;
      const toMax = effectiveMax(
        conv.to_resource_id,
        run,
        bundle.universe,
        bundle.content,
        progress,
      );
      const rawGrant = Math.round(fromAmt * conv.rate);
      const headroom = Number.isFinite(toMax) ? Math.max(0, toMax - toCurrent) : rawGrant;
      const actualGain = Math.min(rawGrant, headroom);
      return { conv, fromAmt, actualGain };
    })
    .filter(
      (x): x is { conv: EndTurnConversion; fromAmt: number; actualGain: number } => x !== null,
    );
  const gainfulEntries = conversionEntries.filter((e) => e.actualGain > 0);
  /** Whether the confirmation modal should pop. Time resource > 0 is the
   *  authoritative trigger when one is declared; otherwise fall back. */
  const shouldConfirmEndTurn = timeResource
    ? (run.resources[timeResource.id] ?? 0) > 0
    : conversionEntries.length > 0;

  function doEndTurn() {
    const fromLocationName = loc(currentLocation?.name, run.current_location_id);
    const oldTurn = run.current_turn;
    const result = dispatch({ kind: 'end_turn' });
    if (
      result.ok &&
      result.session.kind === 'in_run' &&
      !result.session.run.ongoing_event &&
      result.session.run.current_turn > oldTurn
    ) {
      setDialog({
        source: 'turn_transition',
        index: 0,
        scenes: [
          {
            speaker: 'narrator',
            text: t('in_run.turn_transition.body', {
              place: fromLocationName,
              turn: result.session.run.current_turn,
            }),
          },
        ],
      });
    }
  }

  function handleEndTurn() {
    if (dialog || pendingAction) return;
    if (shouldConfirmEndTurn) {
      setPendingEndTurn(true);
      return;
    }
    doEndTurn();
  }

  const currentScene = dialog ? dialog.scenes[dialog.index] : undefined;
  const backgroundPath =
    currentScene?.background_override ?? currentLocation?.background_image ?? '';
  const backgroundUrl = backgroundPath
    ? `/content/${encodeURIComponent(bundle.manifest.id)}/${backgroundPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : '';

  const choicesForDialog = useMemo(() => {
    if (!dialog || dialog.source !== 'event' || !ongoingEvent) return undefined;
    if (dialog.index < dialog.scenes.length - 1) return undefined;
    const condCtx = { state: run, progress, universe: bundle.universe, content: bundle.content };
    return (ongoingEvent.choices ?? []).map((choice: Choice) => {
      const available = !choice.requires || evaluateCondition(choice.requires, condCtx);
      return { choice, available };
    });
  }, [dialog, ongoingEvent, run, progress, bundle]);

  const canEndTurn = !dialog && !pendingAction;
  const showDialog = !!dialog && !!currentScene;
  const viewport = useViewport();

  const sceneOverlay = (
    <>
      <div
        className={`rl-stage__bg ${showDialog ? 'rl-stage__bg--dim' : ''}`}
        style={backgroundUrl ? { backgroundImage: `url("${backgroundUrl}")` } : undefined}
      />
      <MobileSceneHotspots
        bundle={bundle}
        session={session}
        progress={progress}
        onMove={handleMove}
      />
      {showDialog && currentScene && (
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
    </>
  );

  if (viewport === 'mobile') {
    return (
      <>
        <MobileInRunLayout
          bundle={bundle}
          session={session}
          progress={progress}
          dispatch={dispatch}
          onAbandon={onAbandon}
          onAction={handleAction}
          onEndTurn={handleEndTurn}
          onMove={handleMove}
          dialogActive={showDialog || !!pendingAction}
        >
          {sceneOverlay}
        </MobileInRunLayout>
        {pendingAction && !dialog && (
          <CompanionPicker
            bundle={bundle}
            run={run}
            progress={progress}
            action={pendingAction.action}
            onConfirm={(ids) => executeAction(pendingAction.action, pendingAction.locationId, ids)}
            onCancel={() => setPendingAction(null)}
          />
        )}
        {pendingEndTurn && (
          <EndTurnConfirm
            bundle={bundle}
            entries={gainfulEntries}
            wastedEntries={conversionEntries}
            onConfirm={() => {
              setPendingEndTurn(false);
              doEndTurn();
            }}
            onCancel={() => setPendingEndTurn(false)}
          />
        )}
      </>
    );
  }

  return (
    <div className="rl-stage" data-dialog={showDialog ? 'true' : 'false'}>
      <div
        className={`rl-stage__bg ${showDialog ? 'rl-stage__bg--dim' : ''}`}
        style={backgroundUrl ? { backgroundImage: `url("${backgroundUrl}")` } : undefined}
      />

      {currentLocation && (
        <LocationView
          bundle={bundle}
          run={run}
          progress={progress}
          location={currentLocation}
          onMove={handleMove}
        />
      )}

      <TopLeftInfo bundle={bundle} run={run} />
      <TopRightMenu onAbandon={onAbandon} />

      <ResourcePanel bundle={bundle} run={run} progress={progress} />

      {currentLocation && (
        <ActionPanel
          bundle={bundle}
          run={run}
          progress={progress}
          location={currentLocation}
          canEndTurn={canEndTurn}
          onAction={handleAction}
          onEndTurn={handleEndTurn}
        />
      )}

      {showDialog && currentScene && (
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

      {pendingAction && !dialog && (
        <CompanionPicker
          bundle={bundle}
          run={run}
          progress={progress}
          action={pendingAction.action}
          onConfirm={(ids) => executeAction(pendingAction.action, pendingAction.locationId, ids)}
          onCancel={() => setPendingAction(null)}
        />
      )}
      {pendingEndTurn && (
        <EndTurnConfirm
          bundle={bundle}
          entries={gainfulEntries}
          wastedEntries={conversionEntries}
          onConfirm={() => {
            setPendingEndTurn(false);
            doEndTurn();
          }}
          onCancel={() => setPendingEndTurn(false)}
        />
      )}
    </div>
  );
}
