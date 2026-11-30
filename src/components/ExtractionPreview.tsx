// Temporary (Step 4 only): shows what was read from the PDF. Step 5 replaces it with ResultView.
import { useEffect, useRef } from 'react';
import type { ExtractionPreview as Preview } from '../lib/useAnalysis';
import styles from './ExtractionPreview.module.css';

interface ExtractionPreviewProps {
  result: Preview;
  onReset: () => void;
}

export function ExtractionPreview({ result, onReset }: ExtractionPreviewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [result]);

  return (
    <section className={styles.preview} aria-labelledby="preview-heading">
      <h2 id="preview-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
        Odczytany tekst (podgląd)
      </h2>
      <dl className={styles.facts}>
        <dt>Plik</dt>
        <dd>{result.fileName}</dd>
        <dt>Liczba stron</dt>
        <dd>{result.pages}</dd>
        <dt>Liczba znaków</dt>
        <dd>{result.textChars.toLocaleString('pl-PL')}</dd>
      </dl>
      <p className={styles.label}>Pierwsze 500 znaków:</p>
      {/* A focusable, labelled region so keyboard users can scroll it. Rendered as text only. */}
      <pre
        className={styles.text}
        tabIndex={0}
        role="region"
        aria-label="Podgląd odczytanego tekstu"
      >
        {result.preview}
      </pre>
      <button type="button" className="button" onClick={onReset}>
        Wybierz inny plik
      </button>
    </section>
  );
}
