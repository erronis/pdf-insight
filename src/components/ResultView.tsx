import { useEffect, useRef } from 'react';
import { downloadInsight } from '../lib/download';
import { formatDateTime, formatSeconds } from '../lib/format';
import type { Insight } from '../lib/schema';
import { DocumentCard } from './DocumentCard';
import { JsonPreview } from './JsonPreview';
import {
  AmountsTable,
  DatesList,
  EntitiesSection,
  KeyPointsList,
  KeywordList,
  SummarySection,
} from './ResultSections';
import styles from './ResultView.module.css';

interface ResultViewProps {
  insight: Insight;
  /** "history": opened from "Ostatnie analizy", not analyzed just now. */
  source: 'analysis' | 'history';
  onReset: () => void;
}

export function ResultView({ insight, source, onReset }: ResultViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { meta } = insight;

  // Move focus to the result so keyboard and screen reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, [insight]);

  return (
    <section className={styles.result} aria-labelledby="result-heading">
      <h2 id="result-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
        Wynik analizy
      </h2>
      {source === 'history' && (
        <p className={styles.meta}>
          Otwarto z historii — analiza z {formatDateTime(meta.analyzedAt)}.
        </p>
      )}

      <DocumentCard document={insight.document} />

      {meta.truncated && (
        <p className={styles.warning} role="status">
          Dokument był bardzo długi — przeanalizowano tylko jego początkową część.
        </p>
      )}

      {/* Content is in the document's language, so screen readers pronounce it correctly. */}
      <div lang={insight.document.language}>
        <SummarySection summary={insight.summary} />
        <KeyPointsList keyPoints={insight.keyPoints} />
        <EntitiesSection entities={insight.entities} />
        <AmountsTable amounts={insight.amounts} />
        <DatesList dates={insight.dates} />
        <KeywordList keywords={insight.keywords} />
      </div>

      <p className={styles.meta}>
        Model: {meta.model} · Czas analizy: {formatSeconds(meta.durationMs)} s · Fragmenty:{' '}
        {meta.chunks}
      </p>

      <JsonPreview insight={insight} />

      <div className={styles.actions}>
        <button type="button" className="button" onClick={() => downloadInsight(insight)}>
          Pobierz JSON
        </button>
        <button type="button" className="button button-secondary" onClick={onReset}>
          Analizuj kolejny plik
        </button>
      </div>
    </section>
  );
}
