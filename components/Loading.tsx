"use client";
import { useI18n } from "./I18n";

/** Placeholder while a view loads from the API, or a retry when it can't be reached. */
export default function Loading({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <main className="page stack" aria-busy={!error}>
      {error ? (
        <div className="banner info" role="alert">
          <span className="small">{t("serverUnreachable")}</span>
          {onRetry && <button className="btn small secondary" onClick={onRetry}>{t("retry")}</button>}
        </div>
      ) : (
        <p className="small muted" style={{ textAlign: "center", marginBlockStart: 40 }}>{t("loading")}</p>
      )}
    </main>
  );
}
