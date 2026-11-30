import { useEffect, useRef } from 'react';
import { errorMessage, type AppError } from '../lib/errors';
import styles from './ErrorView.module.css';

interface ErrorViewProps {
  error: AppError;
  canRetry: boolean;
  onRetry: () => void;
  onReset: () => void;
}

export function ErrorView({ error, canRetry, onRetry, onReset }: ErrorViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the error so keyboard and screen reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, [error]);

  return (
    <section className={styles.error} aria-labelledby="error-heading">
      <h2 id="error-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
        Nie udało się przeanalizować pliku
      </h2>
      <p role="alert" className={styles.message}>
        {errorMessage(error)}
      </p>
      <div className={styles.actions}>
        {canRetry && (
          <button type="button" className="button" onClick={onRetry}>
            Spróbuj ponownie
          </button>
        )}
        <button
          type="button"
          className={canRetry ? 'button button-secondary' : 'button'}
          onClick={onReset}
        >
          Wybierz inny plik
        </button>
      </div>
    </section>
  );
}
