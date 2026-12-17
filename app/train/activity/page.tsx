"use client";
import { translator, type Locale } from "@/lib/i18n";
import type { Activity } from "@/lib/types";
import type { RunComparison } from "@/lib/engine/analysis";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import DemoBanner from "@/components/DemoBanner";
import { Back, Bar, fmtDuration, fmtPace, Section } from "@/components/ui";
import { useQueryParam } from "@/components/useQueryParam";

interface ActivityData {
  isDemo: boolean; locale: Locale;
  activity: Activity & { paceSecPerKm: number | null };
  comparison: RunComparison | null;
  garmin: { fields: { key: string; value: number; unit: string }[]; zones: number[] | null; label: string | null } | null;
  sets: { exercise: string; setIndex: number; weightKg: number | null; reps: number }[];
}

/** Bidi isolate, so numbers with Latin units keep their order inside Hebrew sentences. */
const iso = (s: string) => `\u2068${s}\u2069`;
const signed = (n: number, unit = "") => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}${unit}`;

function ActivityDetail({ id }: { id: string }) {
  const { data, error, reload } = useApi<ActivityData>(`/view/activity?id=${encodeURIComponent(id)}`);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const a = data.activity;
  const c = data.comparison;
  const intl = data.locale === "he" ? "he-IL" : "en-GB";
  const when = new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" }).format(new Date(a.startTime));
  const sport = a.sport === "run" ? t("kind_run") : a.sport === "strength" ? t("kind_strength") : a.sport;
  const zonesTotal = data.garmin?.zones?.reduce((s, z) => s + z, 0) ?? 0;
  const byExercise = new Map<string, ActivityData["sets"]>();
  for (const s of data.sets) (byExercise.get(s.exercise) ?? byExercise.set(s.exercise, []).get(s.exercise)!).push(s);

  return (
    <main className="page">
      <Back href="/train" label={t("trainTitle")} />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <div className="kind">{sport}</div>
        <h1 className="title" style={{ marginBlockStart: "var(--s1)" }}>{a.name ?? sport}</h1>
        <div className="sub">{when} · {t(`src_${a.source}`)}</div>
      </div>

      <div className="stats">
        {a.distanceM ? <div><div className="label">{t("distance")}</div><div className="value ltr">{(a.distanceM / 1000).toFixed(2)}<small>km</small></div></div> : null}
        <div><div className="label">{t("duration")}</div><div className="value ltr">{fmtDuration(Math.round(a.durationS / 60), t)}</div></div>
        {a.paceSecPerKm ? <div><div className="label">{t("avgPace")}</div><div className="value ltr">{fmtPace(a.paceSecPerKm)}<small>/km</small></div></div> : null}
        {!a.distanceM && a.avgHr ? <div><div className="label">{t("avgHr")}</div><div className="value ltr">{Math.round(a.avgHr)}<small>{t("bpm")}</small></div></div> : null}
        {!a.distanceM && a.calories ? <div><div className="label">{t("kcal")}</div><div className="value ltr">{Math.round(a.calories)}</div></div> : null}
      </div>
      {a.distanceM && (a.avgHr || a.elevationGainM) ? (
        <div className="stats" style={{ marginBlockStart: 0, borderTop: 0 }}>
          <div><div className="label">{t("avgHr")}</div><div className="value ltr">{a.avgHr ? Math.round(a.avgHr) : "—"}<small>{t("bpm")}</small></div></div>
          <div><div className="label">{t("hrMax")}</div><div className="value ltr">{a.maxHr ? Math.round(a.maxHr) : "—"}<small>{t("bpm")}</small></div></div>
          <div><div className="label">{t("elevation")}</div><div className="value ltr">{a.elevationGainM ? Math.round(a.elevationGainM) : "—"}<small>m</small></div></div>
        </div>
      ) : null}

      {c && (
        <Section id="analysis" title={t("analysis")}>
          {c.status === "insufficient" ? (
            <p className="dim">{t("analysisInsufficient", { n: c.similar })}</p>
          ) : (
            <>
              <p style={{ fontSize: "var(--t-body)", lineHeight: 1.45 }}>{t(`verdict_${c.verdict}`)}</p>
              <div className="list" style={{ marginBlockStart: "var(--s3)" }}>
                {c.paceDeltaS !== null && c.medianPaceS !== null && (
                  <div className="li static"><span className="body"><span className="t">{t("avgPace")}</span><span className="s">{t("medianOf", { n: c.similar, v: iso(`${fmtPace(c.medianPaceS)} /km`) })}</span></span>
                    <span className="end ltr">{signed(c.paceDeltaS, " s/km")}</span></div>
                )}
                {c.hrDelta !== null && c.medianHr !== null && (
                  <div className="li static"><span className="body"><span className="t">{t("avgHr")}</span><span className="s">{t("medianOf", { n: c.similar, v: iso(`${c.medianHr} ${t("bpm")}`) })}</span></span>
                    <span className="end ltr">{signed(c.hrDelta, ` ${t("bpm")}`)}</span></div>
                )}
                {c.efficiencyPct !== null && (
                  <div className="li static"><span className="body"><span className="t">{t("efficiency")}</span><span className="s">{t("efficiencyHint")}</span></span>
                    <span className="end ltr">{signed(c.efficiencyPct, "%")}</span></div>
                )}
              </div>
            </>
          )}
          <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("analysisSource")}</p>
        </Section>
      )}

      {data.garmin?.zones && zonesTotal > 0 && (
        <Section id="zones" title={t("hrZones")}>
          <div className="stack" style={{ gap: "var(--s3)" }}>
            {data.garmin.zones.map((z, i) => (
              <div key={i} className="macro-row" style={{ borderBottom: 0, paddingBlock: 0 }}>
                <span>{t("zoneN", { n: i + 1 })}</span>
                <span className="v ltr">{Math.round(z / 60)} <small>{t("minutes")}</small></span>
                <Bar value={z} max={zonesTotal} />
              </div>
            ))}
          </div>
        </Section>
      )}

      {byExercise.size > 0 && (
        <Section id="sets" title={t("exercises")}>
          <div className="list">
            {[...byExercise.entries()].map(([ex, rows]) => (
              <div key={ex} className="li static"><span className="body"><span className="t">{ex}</span>
                <span className="s ltr">{rows.map((r) => `${r.weightKg ?? t("bodyweight")}×${r.reps}`).join(" · ")}</span></span></div>
            ))}
          </div>
        </Section>
      )}

      {data.garmin && data.garmin.fields.length > 0 && (
        <details className="section disclosure">
          <summary><h2>{t("garminMetricsTitle")}</h2></summary>
          <div className="list" style={{ marginBlockStart: "var(--s2)" }}>
            {data.garmin.label && <div className="li static"><span className="body"><span className="t">{t("g_label")}</span></span><span className="end">{data.garmin.label.replace(/_/g, " ").toLowerCase()}</span></div>}
            {data.garmin.fields.map((f) => (
              <div key={f.key} className="li static">
                <span className="body"><span className="t">{t(`g_${f.key}`)}</span></span>
                <span className="end ltr">{f.unit === "s" ? fmtDuration(Math.round(f.value / 60), t) : `${f.value}${f.unit ? ` ${f.unit}` : ""}`}</span>
              </div>
            ))}
          </div>
          <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("garminAsReported")}</p>
        </details>
      )}
    </main>
  );
}

export default function ActivityPage() {
  const id = useQueryParam("id");
  if (id === undefined) return null;
  return <ActivityDetail id={id ?? ""} />;
}
