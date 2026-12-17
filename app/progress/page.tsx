"use client";
import { useState } from "react";
import Link from "next/link";
import { translator, type Locale } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import AppHeader from "@/components/AppHeader";
import DemoBanner from "@/components/DemoBanner";
import Loading from "@/components/Loading";
import { fmtPace, LineChart, Row, Section, Segmented } from "@/components/ui";
import { IconClock } from "@/components/icons";

type Range = "7d" | "30d" | "90d" | "1y";
interface Series { key: string; unit: string; better: "higher" | "lower" | "neutral"; points: { date: string; value: number }[] }
interface ProgressData { isDemo: boolean; locale: Locale; range: Range; from: string; series: Series[]; goals: { goals: string[]; raceDistanceKm: number | null; raceDate: string | null } }

const UNIT: Record<string, string> = { s_per_km: "/km", km: "km", ml_kg_min: "", ms: "ms", bpm: "bpm", h: "h", kg: "kg", sets: "" };

function format(unit: string, v: number): string {
  if (unit === "s_per_km") return fmtPace(v);
  if (unit === "sets" || unit === "bpm" || unit === "ms") return String(Math.round(v));
  return v.toFixed(1);
}

function Trend({ s, t }: { s: Series; t: ReturnType<typeof translator> }) {
  const pts = s.points;
  const last = pts[pts.length - 1];
  const first = pts[0];
  const diff = pts.length > 1 ? last.value - first.value : null;
  const sign = diff === null ? "" : diff > 0 ? "+" : diff < 0 ? "−" : "±";
  const diffText = diff === null ? null : `${sign}${format(s.unit, Math.abs(diff))}${UNIT[s.unit] && s.unit !== "s_per_km" ? ` ${UNIT[s.unit]}` : ""}`;
  // Colour never carries the meaning alone: the sign and unit are always shown.
  const good = diff === null || diff === 0 || s.better === "neutral" ? null : (s.better === "higher") === (diff > 0);
  return (
    <div className="trend">
      <div className="head">
        <span className="label">{t(`ser_${s.key}`)}</span>
        {diffText && <span className="delta ltr" style={{ color: good === null ? undefined : good ? "var(--success)" : "var(--text-2)" }}>{t("sinceStart", { v: diffText })}</span>}
      </div>
      {last ? (
        <>
          <div className="now ltr">{format(s.unit, last.value)}<small>{UNIT[s.unit]}</small></div>
          <div style={{ marginBlockStart: "var(--s2)" }}><LineChart points={pts} format={(v) => format(s.unit, v)} invert={s.unit === "s_per_km"} /></div>
        </>
      ) : <div className="empty" style={{ paddingBlock: "var(--s2)" }}>{t("noTrend")}</div>}
    </div>
  );
}

function raceLine(km: number | null, date: string, t: ReturnType<typeof translator>, locale: Locale) {
  const days = Math.round((new Date(date + "T12:00:00Z").getTime() - Date.now()) / 86400_000);
  const when = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"));
  return [km ? `${km} km` : null, when, days >= 0 ? t("weeksToGo", { n: Math.ceil(days / 7) }) : null].filter(Boolean).join(" · ");
}

export default function ProgressPage() {
  const [range, setRange] = useState<Range>("30d");
  const { data, error, reload } = useApi<ProgressData>(`/view/progress?range=${range}`);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const by = (k: string) => data.series.find((s) => s.key === k)!;
  const groups: [string, string[]][] = [
    ["runningSection", ["pace", "run_km", "vo2max"]],
    ["strengthSection", ["strength_sets"]],
    ["recoverySection", ["hrv", "rhr", "sleep"]],
    ["bodySection", ["weight"]],
  ];
  return (
    <main className="page">
      <AppHeader />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head"><h1 className="title">{t("progressTitle")}</h1></div>
      <Segmented label={t("progressTitle")} value={range} onChange={setRange} options={(["7d", "30d", "90d", "1y"] as Range[]).map((r) => ({ value: r, label: t(`range_${r}`) }))} />
      <Section id="goals" title={t("goalsTitle")} meta={<Link className="meta" href="/profile">{t("edit")}</Link>}>
        <div className="list">
          {data.goals.goals.slice(0, 3).map((g, i) => (
            <div key={g} className="li static">
              <span className="num" aria-hidden>{i + 1}</span>
              <span className="body"><span className="t">{t(`goal_${g}`)}</span>
                {g === "race" && data.goals.raceDate && <span className="s">{raceLine(data.goals.raceDistanceKm, data.goals.raceDate, t, data.locale)}</span>}
              </span>
            </div>
          ))}
        </div>
      </Section>
      {groups.map(([title, keys]) => (
        <Section key={title} id={title} title={t(title)}>
          <div className="list plain">{keys.map((k) => <Trend key={k} s={by(k)} t={t} />)}</div>
        </Section>
      ))}
      {(range === "90d" || range === "1y") && <p className="note" style={{ marginBlockStart: "var(--s3)" }}>{t("weeklyNote")}</p>}
      <Section id="more" title={t("moreData")}>
        <div className="list"><Row href="/progress/records" icon={<IconClock />} title={t("recordsTitle")} sub={t("recordsSub")} /></div>
      </Section>
    </main>
  );
}
