"use client";
import { translator, type Locale } from "@/lib/i18n";
import type { ReviewNote, WeekNumbers } from "@/lib/engine/analysis";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import DemoBanner from "@/components/DemoBanner";
import { Back, Section } from "@/components/ui";

interface WeeklyData { isDemo: boolean; locale: Locale; start: string; end: string; numbers: WeekNumbers; notes: ReviewNote[]; targets: { kcal: number; proteinG: number } | null }

/** Weekly review (§61): last week's numbers from the connected apps, against the four weeks before. */
export default function WeeklyPage() {
  const { data, error, reload } = useApi<WeeklyData>("/view/weekly");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const w = data.numbers;
  const intl = data.locale === "he" ? "he-IL" : "en-GB";
  const day = (d: string) => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
  const vs = (b: number | null, unit: string) => (b === null ? t("noBaseline") : t("vsBaseline", { v: `${b}${unit}` }));

  return (
    <main className="page">
      <Back href="/coaches" label={t("coachesTitle")} />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <h1 className="title">{t("weeklyTitle")}</h1>
        <div className="sub"><span className="ltr">{day(data.start)} – {day(data.end)}</span></div>
      </div>

      {data.notes.length > 0 && (
        <div className="list">
          {data.notes.map((n, i) => (
            <div key={i} className="li static"><span className="body"><span className="t" style={{ fontWeight: 500 }}>{t(`rev_${n.code}`, n.values ?? {})}</span></span></div>
          ))}
        </div>
      )}

      <Section id="training" title={t("training")}>
        <div className="stats" style={{ marginBlockStart: 0 }}>
          <div><div className="label">{t("kind_run")}</div><div className="value ltr">{w.runs}<small>/ {w.plannedRuns}</small></div></div>
          <div><div className="label">{t("distance")}</div><div className="value ltr">{w.runKm}<small>km</small></div></div>
          <div><div className="label">{t("kind_strength")}</div><div className="value ltr">{w.lifts}<small>/ {w.plannedLifts}</small></div></div>
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{vs(w.baseline.runKm, " km")} · {t("trainingTime", { m: w.trainingMin })}</p>
      </Section>

      <Section id="recovery" title={t("recovery")}>
        <div className="stats" style={{ marginBlockStart: 0 }}>
          <div><div className="label">{t("sleep")}</div><div className="value ltr">{w.sleepH ?? "—"}<small>{t("hours")}</small></div><div className="note">{vs(w.baseline.sleepH, "")}</div></div>
          <div><div className="label">HRV</div><div className="value ltr">{w.hrv ?? "—"}<small>ms</small></div><div className="note">{vs(w.baseline.hrv, "")}</div></div>
          <div><div className="label">{t("restingHr")}</div><div className="value ltr">{w.rhr ?? "—"}<small>{t("bpm")}</small></div><div className="note">{vs(w.baseline.rhr, "")}</div></div>
        </div>
      </Section>

      <Section id="nutrition" title={t("fuel")}>
        <div className="stats" style={{ marginBlockStart: 0 }}>
          <div><div className="label">{t("daysWithData")}</div><div className="value ltr">{w.nutritionDays}<small>/ 7</small></div></div>
          <div><div className="label">{t("calories")}</div><div className="value ltr">{w.avgKcal !== null ? w.avgKcal.toLocaleString("en-US") : "—"}</div>{data.targets && <div className="note ltr">/ {data.targets.kcal.toLocaleString("en-US")}</div>}</div>
          <div><div className="label">{t("protein")}</div><div className="value ltr">{w.avgProteinG ?? "—"}<small>g</small></div>{data.targets && <div className="note ltr">/ {data.targets.proteinG} g</div>}</div>
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("weeklySource")}</p>
      </Section>
    </main>
  );
}
