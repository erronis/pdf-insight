// The content sections of a result (SPEC §8.7). Each shows "Brak w dokumencie" when empty, so
// it's visible that the model didn't make anything up.
import type { ReactNode } from 'react';
import { formatAmount, formatDate } from '../lib/format';
import type { Insight } from '../lib/schema';
import styles from './ResultView.module.css';

interface SectionProps {
  title: string;
  isEmpty: boolean;
  children: ReactNode;
}

function Section({ title, isEmpty, children }: SectionProps) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {isEmpty ? <p className={styles.empty}>Brak w dokumencie</p> : children}
    </section>
  );
}

function TextList({ items }: { items: string[] }) {
  return (
    <ul className={styles.list}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function SummarySection({ summary }: { summary: string }) {
  return (
    <Section title="Podsumowanie" isEmpty={summary === ''}>
      <p className={styles.summary}>{summary}</p>
    </Section>
  );
}

export function KeyPointsList({ keyPoints }: { keyPoints: string[] }) {
  return (
    <Section title="Najważniejsze punkty" isEmpty={keyPoints.length === 0}>
      <TextList items={keyPoints} />
    </Section>
  );
}

export function EntitiesSection({ entities }: { entities: Insight['entities'] }) {
  return (
    <div className={styles.columns}>
      <Section title="Organizacje" isEmpty={entities.organizations.length === 0}>
        <TextList items={entities.organizations} />
      </Section>
      <Section title="Osoby" isEmpty={entities.people.length === 0}>
        <TextList items={entities.people} />
      </Section>
    </div>
  );
}

export function AmountsTable({ amounts }: { amounts: Insight['amounts'] }) {
  return (
    <Section title="Kwoty" isEmpty={amounts.length === 0}>
      {/* Wide tables scroll inside this box instead of widening the page (360 px screens). */}
      <div className={styles.tableWrapper}>
        <table className={styles.table}>
          <caption className="visually-hidden">Kwoty wymienione w dokumencie</caption>
          <thead>
            <tr>
              <th scope="col">Kwota</th>
              <th scope="col">Kontekst</th>
            </tr>
          </thead>
          <tbody>
            {amounts.map((amount, index) => (
              <tr key={index}>
                <td className={styles.amount}>{formatAmount(amount.value, amount.currency)}</td>
                <td>{amount.context}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function DatesList({ dates }: { dates: Insight['dates'] }) {
  return (
    <Section title="Daty" isEmpty={dates.length === 0}>
      <ul className={styles.list}>
        {dates.map((item, index) => (
          <li key={index}>
            <time dateTime={item.date} className={styles.date}>
              {formatDate(item.date)}
            </time>{' '}
            — {item.context}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function KeywordList({ keywords }: { keywords: string[] }) {
  return (
    <Section title="Słowa kluczowe" isEmpty={keywords.length === 0}>
      <ul className={styles.tags}>
        {keywords.map((keyword, index) => (
          <li key={index} className={styles.tag}>
            {keyword}
          </li>
        ))}
      </ul>
    </Section>
  );
}
