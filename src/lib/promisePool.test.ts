import { describe, expect, it } from 'vitest';
import { mapWithConcurrency } from './promisePool';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('mapWithConcurrency', () => {
  it('keeps the input order even when later items finish first', async () => {
    const result = await mapWithConcurrency([30, 5, 15, 1], 2, async (ms, index) => {
      await wait(ms);
      return index;
    });
    expect(result).toEqual([0, 1, 2, 3]);
  });

  it('never runs more than `limit` jobs at the same time', async () => {
    let running = 0;
    let maxRunning = 0;
    await mapWithConcurrency([1, 2, 3, 4, 5], 2, async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await wait(5);
      running -= 1;
    });
    expect(maxRunning).toBe(2);
  });

  it('rejects with the first error', async () => {
    const run = mapWithConcurrency([1, 2, 3], 2, (n) =>
      n === 2 ? Promise.reject(new Error('fragment 2 failed')) : Promise.resolve(n),
    );
    await expect(run).rejects.toThrow('fragment 2 failed');
  });

  it('handles an empty list', async () => {
    expect(await mapWithConcurrency([], 2, () => Promise.resolve(1))).toEqual([]);
  });
});
