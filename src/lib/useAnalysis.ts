// The app's state machine (SPEC §8.2): one reducer for every screen, plus a hook that runs the
// work. Step 4 stops after text extraction ("extracted"); Step 5 replaces that with the analysis.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppError, isRetryable, toAppError } from './errors';
import { extractPdfText, hasTextLayer } from './pdfText';
import { validateFile } from './validateFile';

export type Phase = 'reading' | 'analyzing' | 'merging';

/** Temporary Step 4 result: what we read from the PDF. */
export interface ExtractionPreview {
  fileName: string;
  pages: number;
  textChars: number;
  preview: string;
}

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
  | { status: 'extracted'; result: ExtractionPreview }
  | { status: 'error'; error: AppError; canRetry: boolean };

export type Action =
  | { type: 'START'; fileName: string; startedAt: number }
  | { type: 'PROGRESS'; phase: Phase; current: number; total: number }
  | { type: 'EXTRACTED'; result: ExtractionPreview }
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
    case 'EXTRACTED':
      return { status: 'extracted', result: action.result };
    case 'FAIL':
      return { status: 'error', error: action.error, canRetry: isRetryable(action.error.code) };
    case 'RESET':
      return initialState;
  }
}

const PREVIEW_CHARS = 500;

export function useAnalysis() {
  const [state, dispatch] = useReducer(reducer, initialState);
  // The last valid file, so "Spróbuj ponownie" works without picking it again.
  const lastFileRef = useRef<File | null>(null);
  // The running job; a new job or cancel() aborts it.
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastFileRef.current = file;
    dispatch({ type: 'START', fileName: file.name, startedAt: Date.now() });

    try {
      const extracted = await extractPdfText(file, {
        signal: controller.signal,
        onProgress: (current, total) => {
          dispatch({ type: 'PROGRESS', phase: 'reading', current, total });
        },
      });
      if (!hasTextLayer(extracted)) throw new AppError('PDF_NO_TEXT');
      if (controller.signal.aborted) return;
      dispatch({
        type: 'EXTRACTED',
        result: {
          fileName: file.name,
          pages: extracted.pages,
          textChars: extracted.text.length,
          preview: extracted.text.slice(0, PREVIEW_CHARS),
        },
      });
    } catch (error) {
      // Cancelled or replaced by a newer job: that job owns the screen now.
      if (controller.signal.aborted) return;
      dispatch({ type: 'FAIL', error: toAppError(error) });
    }
  }, []);

  /** Validates the picked/dropped files, then starts the job. */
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

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'RESET' });
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'RESET' });
  }, []);

  // Leaving the page (unmount) stops any running job.
  useEffect(() => () => abortRef.current?.abort(), []);

  return { state, analyze, retry, cancel, reset };
}
