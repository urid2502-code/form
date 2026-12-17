"use client";
import { useEffect, useState } from "react";
import { translator, type Locale } from "@/lib/i18n";
import type { Session as PlanSession } from "@/lib/engine/plan-types";
import type { Modifier } from "@/lib/types";
import type { WeekDay } from "@/lib/training";
import { useApi } from "@/lib/client";
import AppHeader from "@/components/AppHeader";
import DemoBanner from "@/components/DemoBanner";
import Loading from "@/components/Loading";
import Modify from "@/components/today/Modify";
import { fmtPace, Row, Section, Segmented } from "@/components/ui";
import { sessionIcon, sessionMeta } from "@/components/session";
import { IconCheck, IconLift, IconRun, IconStretch } from "@/components/icons";

interface HistoryRow { id: number; date: string; sport: string; name: string | null; durationS: number; distanceM: number | null; avgHr: number | null; source: string; paceSecPerKm: number | null }
interface Library { focus: string; exercises: { name: string; reps: string; restSec: number }[] }
interface TrainData {
  isDemo: boolean; locale: Locale; date: string; sessions: PlanSession[]; headline: string; modifiers: Modifier[]; pain: boolean;
  week: WeekDay[]; history: HistoryRow[]; library: Library[];
}

const sportIcon = (sport: string) => (sport === "run" ? <IconRun /> : sport === "strength" ? <IconLift /> : <IconStretch />);

export default function TrainPage() {
  const { data, error, reload } = useApi<TrainData>("/view/train");
  const [tab, setTab] = useState<"plan" | "history" | "library">("plan");
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => { if (data && !day) setDay(data.date); }, [data, day]);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const intl = data.locale === "he" ? "he-IL" : "en-GB";
  const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intl, { ...o, timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
  const selected = data.week.find((w) => w.date === (day ?? data.date)) ?? data.week[0];
  const km = (m: number | null) => (m ? `${(m / 1000).toFixed(1)} km` : null);
  const min = (s: number) => `${Math.round(s / 60)} ${t("minutes")}`;
  const sportName = (sport: string) => (sport === "run" ? t("kind_run") : sport === "strength" ? t("kind_strength") : sport);
  const scheduledLater = !selected.isToday && !selected.isPast && (selected.scheduled.run || selected.scheduled.lift);
  const empty = selected.isToday ? data.sessions.length === 0 && selected.completed.length === 0 : selected.completed.length === 0 && !scheduledLater;

  return (
    <main className="page">
      <AppHeader />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head"><h1 className="title">{t("trainTitle")}</h1></div>
      <Segmented label={t("trainTitle")} value={tab} onChange={setTab} options={[{ value: "plan", label: t("plan") }, { value: "history", label: t("historyTab") }, { value: "library", label: t("library") }]} />

      {tab === "plan" && (
        <>
          <Section id="week" title={t("thisWeek")}>
            <div className="week" role="group" aria-label={t("thisWeek")}>
              {data.week.map((w) => (
                <button key={w.date} className={w.isToday ? "today" : undefined} aria-pressed={w.date === selected.date} onClick={() => setDay(w.date)}
                  aria-label={fmtDay(w.date, { weekday: "long", day: "numeric", month: "long" })}>
                  <span className="d">{fmtDay(w.date, { weekday: "short" })}</span>
                  <span className="n">{Number(w.date.slice(8))}</span>
                  <span className="mark">{w.completed.length ? <IconCheck size={14} /> : w.scheduled.run || w.scheduled.lift ? <i /> : null}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section id="day" title={selected.isToday ? t("today") : fmtDay(selected.date, { weekday: "long", day: "numeric", month: "long" })}>
            <div className="list">
              {selected.isToday && data.sessions.map((s, i) => (
                <Row key={i} href={`/train/session?i=${i}`} icon={sessionIcon(s)} kind={t(`kind_${s.kind}`)} title={s.title} sub={sessionMeta(s, t)} />
              ))}
              {selected.completed.map((a) => (
                <Row key={a.id} href={`/train/activity?id=${a.id}`} icon={sportIcon(a.sport)} kind={sportName(a.sport)} title={a.name ?? sportName(a.sport)}
                  sub={[min(a.durationS), km(a.distanceM), t(`src_${a.source}`)].filter(Boolean).join(" · ")} end={<span className="accent"><IconCheck size={18} /></span>} />
              ))}
              {scheduledLater && selected.scheduled.lift && <Row icon={<IconLift />} kind={t("kind_strength")} title={t("plannedLift")} />}
              {scheduledLater && selected.scheduled.run && <Row icon={<IconRun />} kind={t("kind_run")} title={selected.scheduled.longRun ? t("plannedLong") : t("plannedRun")} />}
              {empty && <div className="empty">{selected.isToday ? t("restToday") : t("noSessionDay")}</div>}
            </div>
            {scheduledLater && <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("plannedNote")}</p>}
          </Section>

          {selected.isToday && <Modify initial={data.modifiers} pain={data.pain} />}
        </>
      )}

      {tab === "history" && (
        <Section id="hist" title={t("historyTab")}>
          <div className="list">
            {data.history.length === 0 && <div className="empty">{t("noHistoryYet")}</div>}
            {data.history.map((a) => (
              <Row key={a.id} href={`/train/activity?id=${a.id}`} icon={sportIcon(a.sport)} title={a.name ?? sportName(a.sport)}
                sub={[fmtDay(a.date, { day: "numeric", month: "short" }), min(a.durationS), km(a.distanceM), a.paceSecPerKm ? `${fmtPace(a.paceSecPerKm)} /km` : null, a.avgHr ? `${Math.round(a.avgHr)} ${t("bpm")}` : null].filter(Boolean).join(" · ")}
                end={<span className="xs muted">{t(`src_${a.source}`)}</span>} />
            ))}
          </div>
        </Section>
      )}

      {tab === "library" && data.library.map((g) => (
        <Section key={g.focus} id={`lib-${g.focus}`} title={t(`focus_${g.focus}`)}>
          <div className="list">
            {g.exercises.map((e) => <Row key={e.name} title={e.name} sub={`${e.reps} · ${t("rest")} ${e.restSec}${t("s")}`} />)}
          </div>
        </Section>
      ))}
    </main>
  );
}
