import styles from './PrivacyNotice.module.css';

interface PrivacyNoticeProps {
  /** e.g. "Anthropic Claude"; Step 5 reads it from GET /api/health. */
  providerLabel?: string;
  /** Google's free tier may use submitted content to improve its services. */
  isGemini?: boolean;
}

/** Shown before upload: the brief requires telling users that the file goes to an AI API. */
export function PrivacyNotice({
  providerLabel = 'zewnętrzny dostawca AI',
  isGemini = false,
}: PrivacyNoticeProps) {
  return (
    <section className={styles.notice} aria-labelledby="privacy-heading">
      <h2 id="privacy-heading" className={styles.heading}>
        Jak to działa
      </h2>
      <p className={styles.text}>
        Tekst z pliku PDF jest odczytywany w Twojej przeglądarce, a następnie wysyłany do
        zewnętrznego API AI ({providerLabel}) w celu analizy. Nasz serwer niczego nie zapisuje.
        {isGemini &&
          ' W darmowym planie Google może wykorzystywać przesłane treści do ulepszania swoich usług.'}{' '}
        Nie wgrywaj dokumentów poufnych ani zawierających dane osobowe. Historia analiz jest
        zapisywana tylko w tej przeglądarce.
      </p>
    </section>
  );
}
