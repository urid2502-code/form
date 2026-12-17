"use client";
import { translator, type Locale } from "@/lib/i18n";
import type { RecordItem } from "@/lib/engine/analysis";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import DemoBanner from "@/components/DemoBanner";
import { Back, fmtPace, Row } from "@/components/ui";

/** Records (§64): found in imported activities; nothing typed in. */
export default function RecordsPage() {
  const { data, error, reload } = useApi<{ isDemo: boolean; locale: Locale; records: RecordItem[]; since: string | null }>("/view/records");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const intl = data.locale === "he" ? "he-IL" : "en-GB";
  const day = (d: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
  const value = (r: RecordItem) => (r.unit === "s_per_km" ? `${fmtPace(r.value)} /km` : `${r.value} ${r.unit}`);
  const running = data.records.filter((r) => r.key !== "e1rm");
  const strength = data.records.filter((r) => r.key === "e1rm");

  return (
    <main className="page">
      <Back href="/progress" label={t("progressTitle")} />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <h1 className="title">{t("recordsTitle")}</h1>
        {data.since && <div className="sub">{t("recordsSince", { d: day(data.since) })}</div>}
      </div>

      <section className="section">
        <div className="section-head"><h2>{t("running")}</h2></div>
        <div className="list">
          {running.length === 0 && <div className="empty">{t("noRecords")}</div>}
          {running.map((r) => (
            <Row key={r.key} href={r.activityId ? `/train/activity?id=${r.activityId}` : undefined} title={t(`rec_${r.key}`)} sub={day(r.date)} end={<span className="ltr" style={{ color: "var(--text)" }}>{value(r)}</span>} />
          ))}
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("recordsPaceNote")}</p>
      </section>

      <section className="section">
        <div className="section-head"><h2>{t("strength")}</h2></div>
        <div className="list">
          {strength.length === 0 && <div className="empty">{t("noStrengthRecords")}</div>}
          {strength.map((r) => (
            <Row key={r.exercise} title={r.exercise!} sub={`${t("rec_e1rm")} · ${day(r.date)}`} end={<span className="ltr" style={{ color: "var(--text)" }}>{value(r)}</span>} />
          ))}
        </div>
      </section>
    </main>
  );
}
