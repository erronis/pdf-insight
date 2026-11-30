import { useState } from 'react';
import { insightToJson } from '../lib/download';
import type { Insight } from '../lib/schema';
import styles from './ResultView.module.css';

/** "Podgląd JSON" (F-05): the exact JSON that the download contains, plus a copy button. */
export function JsonPreview({ insight }: { insight: Insight }) {
  const [copyStatus, setCopyStatus] = useState('');
  const json = insightToJson(insight);

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopyStatus('Skopiowano');
    } catch {
      setCopyStatus('Nie udało się skopiować. Zaznacz tekst ręcznie.');
    }
  }

  return (
    <details className={styles.json}>
      <summary className={styles.jsonSummary}>Podgląd JSON</summary>
      <pre
        className={styles.jsonCode}
        tabIndex={0}
        role="region"
        aria-label="Wynik w formacie JSON"
      >
        <code>{json}</code>
      </pre>
      <div className={styles.actions}>
        <button type="button" className="button button-secondary" onClick={() => void copy()}>
          Kopiuj JSON
        </button>
        {/* Announced by screen readers after copying. */}
        <span aria-live="polite" className={styles.muted}>
          {copyStatus}
        </span>
      </div>
    </details>
  );
}
