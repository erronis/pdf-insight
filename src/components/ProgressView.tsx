import { useEffect, useState } from 'react';
import type { Phase } from '../lib/useAnalysis';
import styles from './ProgressView.module.css';

interface ProgressViewProps {
  fileName: string;
  phase: Phase;
  current: number;
  total: number;
  startedAt: number;
  onCancel: () => void;
}

function phaseText(phase: Phase, current: number, total: number): string {
  if (phase === 'reading') {
    return total > 0 ? `Odczytuję tekst… (strona ${current} z ${total})` : 'Odczytuję tekst…';
  }
  if (phase === 'merging') return 'Łączę wyniki…';
  // Long documents: fragments run in parallel, so we count finished ones.
  return total > 1
    ? `Analizuję fragmenty dokumentu… (gotowe: ${current} z ${total})`
    : 'Analizuję dokument…';
}

/** What screen readers hear: only phase changes, not every page or fragment. */
function phaseAnnouncement(phase: Phase, total: number): string {
  if (phase === 'reading') return 'Odczytuję tekst';
  if (phase === 'merging') return 'Łączę wyniki';
  return total > 1 ? `Analizuję ${total} fragmenty dokumentu` : 'Analizuję dokument';
}

/** Elapsed whole seconds since `startedAt`, updated every second. */
function useElapsedSeconds(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

export function ProgressView(props: ProgressViewProps) {
  const seconds = useElapsedSeconds(props.startedAt);

  return (
    <section className={styles.progress} aria-labelledby="progress-heading" aria-busy="true">
      <h2 id="progress-heading" className={styles.heading}>
        {props.fileName}
      </h2>
      <div className={styles.row}>
        <span className={styles.spinner} aria-hidden="true" />
        <p className={styles.phase}>{phaseText(props.phase, props.current, props.total)}</p>
      </div>
      {/* Screen readers hear phase changes, not every page or second. */}
      <p className="visually-hidden" aria-live="polite">
        {phaseAnnouncement(props.phase, props.total)}
      </p>
      <p className={styles.elapsed}>Czas: {seconds} s</p>
      <button type="button" className="button button-secondary" onClick={props.onCancel}>
        Anuluj
      </button>
    </section>
  );
}
