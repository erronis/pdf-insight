// The reducer is pure, so the state machine can be tested without React.
import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import type { Insight } from './schema';
import { initialState, reducer, type State } from './useAnalysis';

const processing: State = {
  status: 'processing',
  fileName: 'umowa.pdf',
  phase: 'reading',
  current: 0,
  total: 0,
  startedAt: 1000,
};

describe('analysis state machine', () => {
  it('starts in idle', () => {
    expect(initialState).toEqual({ status: 'idle' });
  });

  it('START → processing, reading phase, with the file name', () => {
    expect(
      reducer(initialState, { type: 'START', fileName: 'umowa.pdf', startedAt: 1000 }),
    ).toEqual(processing);
  });

  it('PROGRESS updates the page counter while processing', () => {
    const next = reducer(processing, { type: 'PROGRESS', phase: 'reading', current: 2, total: 4 });
    expect(next).toMatchObject({ status: 'processing', current: 2, total: 4 });
  });

  it('ignores PROGRESS after cancel (late events from the aborted job)', () => {
    expect(
      reducer(initialState, { type: 'PROGRESS', phase: 'reading', current: 3, total: 4 }),
    ).toBe(initialState);
  });

  it('SUCCESS → shows the result', () => {
    const insight = { summary: 'Umowa.' } as Insight; // the reducer only stores it
    expect(reducer(processing, { type: 'SUCCESS', insight, source: 'analysis' })).toEqual({
      status: 'success',
      insight,
      source: 'analysis',
    });
  });

  it('FAIL with a file error → error without retry', () => {
    const next = reducer(processing, { type: 'FAIL', error: new AppError('PDF_ENCRYPTED') });
    expect(next).toMatchObject({ status: 'error', canRetry: false });
  });

  it('FAIL with a network error → error with retry', () => {
    const next = reducer(processing, { type: 'FAIL', error: new AppError('NETWORK') });
    expect(next).toMatchObject({ status: 'error', canRetry: true });
  });

  it('RESET → idle from any state', () => {
    expect(reducer(processing, { type: 'RESET' })).toEqual(initialState);
  });
});
