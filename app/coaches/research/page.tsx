"use client";
import { translator, type Locale } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import { Back } from "@/components/ui";

/** Research (§53). The research pipeline isn't built yet; this screen says so rather than showing invented findings. */
export default function ResearchPage() {
  const { data, error, reload } = useApi<{ locale: Locale }>("/me");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  return (
    <main className="page">
      <Back href="/coaches" label={t("tabCoaches")} />
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <h1 className="title">{t("research")}</h1>
        <div className="sub">{t("researchSub")}</div>
      </div>
      <p className="dim">{t("researchEmpty")}</p>
    </main>
  );
}
