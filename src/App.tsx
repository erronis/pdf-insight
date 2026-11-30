import { useEffect } from 'react';
import styles from './App.module.css';
import { Dropzone } from './components/Dropzone';
import { ErrorView } from './components/ErrorView';
import { ExtractionPreview } from './components/ExtractionPreview';
import { PrivacyNotice } from './components/PrivacyNotice';
import { ProgressView } from './components/ProgressView';
import { useAnalysis } from './lib/useAnalysis';

const REPO_URL = 'https://github.com/erronis/pdf-insight';

/** A file dropped outside the drop zone would make the browser open it and leave the app. */
function usePreventFileDropOutsideZone() {
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);
}

export function App() {
  const { state, analyze, retry, cancel, reset } = useAnalysis();
  usePreventFileDropOutsideZone();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>PDF Insight</h1>
        <p className={styles.tagline}>Wgraj PDF — otrzymasz podsumowanie i dane w formacie JSON.</p>
      </header>

      <main>
        {state.status === 'idle' && (
          <>
            <Dropzone onFiles={(files) => void analyze(files)} />
            <PrivacyNotice />
          </>
        )}
        {state.status === 'processing' && (
          <ProgressView
            fileName={state.fileName}
            phase={state.phase}
            current={state.current}
            total={state.total}
            startedAt={state.startedAt}
            onCancel={cancel}
          />
        )}
        {state.status === 'error' && (
          <ErrorView
            error={state.error}
            canRetry={state.canRetry}
            onRetry={() => void retry()}
            onReset={reset}
          />
        )}
        {state.status === 'extracted' && (
          <ExtractionPreview result={state.result} onReset={reset} />
        )}
      </main>

      <footer className={styles.footer}>
        <a href={REPO_URL}>Kod źródłowy na GitHubie</a> · Projekt demonstracyjny
      </footer>
    </div>
  );
}
