/**
 * useEngine — React state wrapper around the pure-function reducer.
 *
 * Holds SessionState + PlayerProgress; dispatch(intent) walks the reducer once
 * and returns ReducerResult for callers that need the immediate outcome.
 * For demo, pre-unlocks the first loadout item in the library so pre-run flow
 * has something to pick. Production save layer will replace progress wiring.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  makeFreshProgress,
  makeMainMenuSession,
  reduce,
  startNewRun as startNewRunInner,
  toMainMenu,
} from '../engine/reducer';
import type {
  EngineError,
  Intent,
  ReducerContext,
  ReducerResult,
  SessionState,
} from '../types/intent';
import type { PlayerProgress } from '../types/progress';
import type { UniverseBundle } from './api';

export interface UseEngine {
  session: SessionState;
  progress: PlayerProgress;
  error: EngineError | undefined;
  dispatch: (intent: Intent) => ReducerResult;
  startNewRun: () => void;
  returnToMainMenu: () => void;
}

export function useEngine(bundle: UniverseBundle): UseEngine {
  const [session, setSession] = useState<SessionState>(makeMainMenuSession);
  const [progress, setProgress] = useState<PlayerProgress>(() =>
    makeFreshProgress(bundle.universe.id),
  );
  const [error, setError] = useState<EngineError | undefined>(undefined);

  // Reset session whenever the bundle id changes.
  useEffect(() => {
    setSession(makeMainMenuSession());
    setProgress(makeFreshProgress(bundle.universe.id));
    setError(undefined);
  }, [bundle.universe.id]);

  // Pre-unlock the first loadout item so select_items has something to offer.
  useEffect(() => {
    const firstLoadout = Array.from(bundle.content.items.values()).find(
      (it) => it.activation.kind === 'loadout',
    );
    if (!firstLoadout) return;
    setProgress((p) =>
      p.unlocked_item_library.includes(firstLoadout.id)
        ? p
        : { ...p, unlocked_item_library: [...p.unlocked_item_library, firstLoadout.id] },
    );
  }, [bundle]);

  const buildContext = useCallback(
    (p: PlayerProgress): ReducerContext => ({
      universe: bundle.universe,
      content: bundle.content,
      progress: p,
      content_snapshot_hash: bundle.contentSnapshotHash,
    }),
    [bundle],
  );

  const dispatch = useCallback(
    (intent: Intent): ReducerResult => {
      const result = reduce(session, intent, buildContext(progress));
      if (result.ok) {
        setSession(result.session);
        setProgress(result.progress);
        setError(undefined);
      } else {
        setError(result.error);
      }
      return result;
    },
    [session, progress, buildContext],
  );

  const startNewRun = useCallback(() => {
    setSession(startNewRunInner());
    setError(undefined);
  }, []);

  const returnToMainMenu = useCallback(() => {
    setSession(toMainMenu());
    setError(undefined);
  }, []);

  return useMemo(
    () => ({ session, progress, error, dispatch, startNewRun, returnToMainMenu }),
    [session, progress, error, dispatch, startNewRun, returnToMainMenu],
  );
}
