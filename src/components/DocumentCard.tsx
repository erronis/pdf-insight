import { documentTypeLabel, formatDate, languageName } from '../lib/format';
import type { Insight } from '../lib/schema';
import styles from './ResultView.module.css';

export function DocumentCard({ document }: { document: Insight['document'] }) {
  return (
    <div className={styles.card}>
      <p className={styles.cardTitle} lang={document.language}>
        {document.title ?? document.fileName}
        {document.title === null && (
          <span className={styles.muted}> (brak tytułu w dokumencie)</span>
        )}
      </p>
      <dl className={styles.facts}>
        <dt>Typ</dt>
        <dd>
          <span className={styles.badge}>{documentTypeLabel(document.type)}</span>
        </dd>
        <dt>Język</dt>
        <dd>{languageName(document.language)}</dd>
        <dt>Data dokumentu</dt>
        <dd>{document.date === null ? 'brak w dokumencie' : formatDate(document.date)}</dd>
        <dt>Liczba stron</dt>
        <dd>{document.pages}</dd>
        <dt>Plik</dt>
        <dd>{document.fileName}</dd>
      </dl>
    </div>
  );
}
