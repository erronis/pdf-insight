// Runs async work on a list with at most `limit` jobs at the same time (SPEC §8.9).
// Results keep the input order. The first failure rejects the whole run.

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;

  // Each "worker" takes the next unstarted item until none are left.
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      // `index < items.length`, so the item exists (the cast only satisfies noUncheckedIndexedAccess).
      results[index] = await work(items[index] as T, index);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
