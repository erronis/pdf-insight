// The app's state machine (SPEC §8.2): one reducer for every screen, plus a hook that runs the
// analysis. Components only read `state` and call the hook's functions.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { analyzeDocument, type Phase } from '../api/analyzeDocument';
import { isRetryable, toAppError, type AppError } from './errors';
import type { Insight } from './schema';
import { validateFile } from './validateFile';

export type { Phase };

export type State =
  | { status: 'idle' }
  | {
      status: 'processing';
      fileName: string;
      phase: Phase;
      current: number;
      total: number;
      startedAt: number;
    }
  | { status: 'success'; insight: Insight; source: 'analysis' | 'history' }
  | { status: 'error'; error: AppError; canRetry: boolean };

export type Action =
  | { type: 'START'; fileName: string; startedAt: number }
  | { type: 'PROGRESS'; phase: Phase; current: number; total: number }
  | { type: 'SUCCESS'; insight: Insight; source: 'analysis' | 'history' }
  | { type: 'FAIL'; error: AppError }
  | { type: 'RESET' };

export const initialState: State = { status: 'idle' };

/** Pure: (state, action) → next state. Unit-tested on its own. */
export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'START':
      return {
        status: 'processing',
        fileName: action.fileName,
        phase: 'reading',
        current: 0,
        total: 0,
        startedAt: action.startedAt,
      };
    case 'PROGRESS':
      // Late progress from a cancelled run must not bring the progress screen back.
      if (state.status !== 'processing') return state;
      return { ...state, phase: action.phase, current: action.current, total: action.total };
    case 'SUCCESS':
      return { status: 'success', insight: action.insight, source: action.source };
    case 'FAIL':
      return { status: 'error', error: action.error, canRetry: isRetryable(action.error.code) };
    case 'RESET':
      return initialState;
  }
}

export interface AnalysisOptions {
  /** Called once per finished analysis (not when opening from history), e.g. to save it. */
  onAnalyzed?: (insight: Insight) => void;
}

export function useAnalysis({ onAnalyzed }: AnalysisOptions = {}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  // The last valid file, so "Spróbuj ponownie" works without picking it again.
  const lastFileRef = useRef<File | null>(null);
  // The running job; a new job or cancel() aborts it.
  const abortRef = useRef<AbortController | null>(null);
  // Always the latest callback, without restarting `run` when the parent re-renders.
  const onAnalyzedRef = useRef(onAnalyzed);
  useEffect(() => {
    onAnalyzedRef.current = onAnalyzed;
  }, [onAnalyzed]);

  const run = useCallback(async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastFileRef.current = file;
    dispatch({ type: 'START', fileName: file.name, startedAt: Date.now() });

    try {
      const insight = await analyzeDocument(file, {
        signal: controller.signal,
        onProgress: (progress) => dispatch({ type: 'PROGRESS', ...progress }),
      });
      if (controller.signal.aborted) return;
      dispatch({ type: 'SUCCESS', insight, source: 'analysis' });
      onAnalyzedRef.current?.(insight);
    } catch (error) {
      // Cancelled or replaced by a newer job: that job owns the screen now.
      if (controller.signal.aborted) return;
      dispatch({ type: 'FAIL', error: toAppError(error) });
    }
  }, []);

  /** Validates the picked/dropped files, then starts the analysis. */
  const analyze = useCallback(
    async (files: FileList | File[]) => {
      const checked = await validateFile(files);
      if (checked === null) return;
      if ('error' in checked) {
        abortRef.current?.abort();
        dispatch({ type: 'FAIL', error: checked.error });
        return;
      }
      await run(checked.file);
    },
    [run],
  );

  const retry = useCallback(async () => {
    if (lastFileRef.current !== null) await run(lastFileRef.current);
  }, [run]);

  /** Stops the running analysis and goes back to the start screen (no error shown). */
  const cancel = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'RESET' });
  }, []);

  /** "Analizuj kolejny plik" / "Wybierz inny plik". */
  const reset = cancel;

  /** Shows a saved result. No API call: the result is already validated. */
  const openFromHistory = useCallback((insight: Insight) => {
    abortRef.current?.abort();
    dispatch({ type: 'SUCCESS', insight, source: 'history' });
  }, []);

  // Leaving the page (unmount) stops any running job.
  useEffect(() => () => abortRef.current?.abort(), []);

  return { state, analyze, retry, cancel, reset, openFromHistory };
}
