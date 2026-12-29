import { useI18n } from "../i18n/index.jsx";

export function EmptyState({ emoji, title, text, children }) {
  return (
    <div className="empty">
      <span className="empty-emoji" aria-hidden="true">
        {emoji}
      </span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

export function LoadingState() {
  const { t } = useI18n();
  return (
    <main className="screen" aria-busy="true">
      <p className="sr-only" role="status">
        {t("states.loading")}
      </p>
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-card" />
      <div className="skeleton-grid">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="skeleton skeleton-tile" />
        ))}
      </div>
    </main>
  );
}

export function ErrorState({ onRetry }) {
  const { t } = useI18n();
  return (
    <main className="screen centered" role="alert">
      <EmptyState emoji="🫗" title={t("states.errorTitle")} text={t("states.errorText")}>
        <button type="button" className="btn primary" onClick={onRetry}>
          {t("common.retry")}
        </button>
      </EmptyState>
    </main>
  );
}

export function OfflineBanner() {
  const { t } = useI18n();
  return (
    <p className="banner" role="status">
      <span aria-hidden="true">📡</span> {t("states.offline")}
    </p>
  );
}
