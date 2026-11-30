// "Ostatnie analizy" on the start screen (F-09). Hidden when the history is empty.
import { documentTypeLabel, formatDateTime } from '../lib/format';
import type { HistoryEntry } from '../lib/history';
import type { Insight } from '../lib/schema';
import styles from './HistoryList.module.css';

interface HistoryListProps {
  entries: HistoryEntry[];
  onOpen: (insight: Insight) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export function HistoryList({ entries, onOpen, onRemove, onClear }: HistoryListProps) {
  if (entries.length === 0) return null;

  function handleClear() {
    // A native dialog: simple, keyboard-accessible, and it can't be triggered by accident.
    if (window.confirm('Usunąć całą historię analiz z tej przeglądarki?')) onClear();
  }

  return (
    <section className={styles.history} aria-labelledby="history-heading">
      <h2 id="history-heading" className={styles.heading}>
        Ostatnie analizy
      </h2>
      <ul className={styles.list}>
        {entries.map(({ id, savedAt, insight }) => {
          const fileName = insight.document.fileName;
          return (
            <li key={id} className={styles.item}>
              <div className={styles.info}>
                <span className={styles.fileName}>{fileName}</span>
                <span className={styles.details}>
                  <span className={styles.badge}>{documentTypeLabel(insight.document.type)}</span>{' '}
                  <time dateTime={savedAt}>{formatDateTime(savedAt)}</time>
                </span>
              </div>
              <div className={styles.actions}>
                <button
                  type="button"
                  className="button"
                  aria-label={`Otwórz wynik: ${fileName}`}
                  onClick={() => onOpen(insight)}
                >
                  Otwórz
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Usuń z historii: ${fileName}`}
                  onClick={() => onRemove(id)}
                >
                  Usuń
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className="button button-secondary" onClick={handleClear}>
        Wyczyść historię
      </button>
    </section>
  );
}
