// React wrapper around history.ts: keeps the list in state and in localStorage in sync.
import { useCallback, useState } from 'react';
import {
  clearHistory,
  loadHistory,
  removeFromHistory,
  saveToHistory,
  type HistoryEntry,
  type StorageLike,
} from './history';
import type { Insight } from './schema';

/** localStorage, or null when the browser blocks it (e.g. some private modes): no history then. */
function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useHistory() {
  const [storage] = useState(browserStorage);
  const [entries, setEntries] = useState<HistoryEntry[]>(() =>
    storage === null ? [] : loadHistory(storage),
  );

  const add = useCallback(
    (insight: Insight) => {
      if (storage !== null) setEntries(saveToHistory(storage, insight));
    },
    [storage],
  );

  const remove = useCallback(
    (id: string) => {
      if (storage !== null) setEntries(removeFromHistory(storage, id));
    },
    [storage],
  );

  const clear = useCallback(() => {
    if (storage === null) return;
    clearHistory(storage);
    setEntries([]);
  }, [storage]);

  return { entries, add, remove, clear };
}
