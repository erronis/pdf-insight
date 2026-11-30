import styles from './PrivacyNotice.module.css';

interface PrivacyNoticeProps {
  /** e.g. "Anthropic Claude"; read from GET /api/health. */
  providerLabel?: string;
  /** Google's free tier may use submitted content to improve its services. */
  isGemini?: boolean;
}

/**
 * Shown before upload: the brief requires telling users that the file goes to an AI API.
 * The data-use warning is a separate, orange box so it isn't skimmed over.
 */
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
      </p>
      <div className={styles.warning}>
        <span className={styles.icon} aria-hidden="true">
          ⚠️
        </span>
        <p className={styles.warningText}>
          {/* "Uwaga" in words, so the warning doesn't rely on colour or the icon alone. */}
          <strong>Uwaga:</strong>
          {isGemini &&
            ' W darmowym planie Google może wykorzystywać przesłane treści do ulepszania swoich usług.'}{' '}
          Nie wgrywaj dokumentów poufnych ani zawierających dane osobowe. Historia analiz jest
          zapisywana tylko w tej przeglądarce.
        </p>
      </div>
    </section>
  );
}
