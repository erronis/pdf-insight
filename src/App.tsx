import { useEffect, useState } from 'react';
import styles from './App.module.css';
import { getHealth } from './api/client';
import { Dropzone } from './components/Dropzone';
import { ErrorView } from './components/ErrorView';
import { HistoryList } from './components/HistoryList';
import { PrivacyNotice } from './components/PrivacyNotice';
import { ProgressView } from './components/ProgressView';
import { ResultView } from './components/ResultView';
import { useAnalysis } from './lib/useAnalysis';
import { useHistory } from './lib/useHistory';

const REPO_URL = 'https://github.com/erronis/pdf-insight';

const PROVIDER_LABELS = { gemini: 'Google Gemini', anthropic: 'Anthropic Claude' } as const;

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

/** Which AI provider the Worker uses, for the privacy notice. null until known (or if offline). */
function useProvider(): keyof typeof PROVIDER_LABELS | null {
  const [provider, setProvider] = useState<keyof typeof PROVIDER_LABELS | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then((health) => setProvider(health.provider))
      // The notice falls back to a generic label; the analysis itself reports real errors.
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return provider;
}

export function App() {
  const history = useHistory();
  const { state, analyze, retry, cancel, reset, openFromHistory } = useAnalysis({
    onAnalyzed: history.add,
  });
  const provider = useProvider();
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
            <PrivacyNotice
              {...(provider !== null && { providerLabel: PROVIDER_LABELS[provider] })}
              isGemini={provider === 'gemini'}
            />
            <HistoryList
              entries={history.entries}
              onOpen={openFromHistory}
              onRemove={history.remove}
              onClear={history.clear}
            />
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
        {state.status === 'success' && (
          <ResultView insight={state.insight} source={state.source} onReset={reset} />
        )}
      </main>

      <footer className={styles.footer}>
        <a href={REPO_URL}>Kod źródłowy na GitHubie</a> · Projekt demonstracyjny
      </footer>
    </div>
  );
}
