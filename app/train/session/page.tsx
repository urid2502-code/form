"use client";
import Link from "next/link";
import { translator, type Locale } from "@/lib/i18n";
import type { Session as PlanSession } from "@/lib/engine/plan-types";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import DemoBanner from "@/components/DemoBanner";
import { Back, Section } from "@/components/ui";
import { sessionMeta } from "@/components/session";
import { useQueryParam } from "@/components/useQueryParam";
import { IconPlay } from "@/components/icons";
import { MANUAL_ENTRY } from "@/lib/features";

interface SessionData { isDemo: boolean; locale: Locale; index: number; session: PlanSession; last: Record<string, { date: string; sets: { weightKg: number | null; reps: number }[] }> }

function SessionDetail({ i }: { i: string }) {
  const { data, error, reload } = useApi<SessionData>(`/view/session?i=${encodeURIComponent(i)}`);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  const s = data.session;
  const fmtLast = (ex: string) => {
    const l = data.last[ex];
    if (!l) return t("firstTime");
    return t("lastTime", { v: l.sets.map((x) => `${x.weightKg === null ? t("bodyweight") : x.weightKg}×${x.reps}`).join(", ") });
  };

  return (
    <main className="page">
      <Back href="/train" label={t("trainTitle")} />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <div className="kind">{t(`kind_${s.kind}`)}</div>
        <h1 className="title" style={{ marginBlockStart: "var(--s1)" }}>{s.title}</h1>
        <div className="sub">{sessionMeta(s, t)}</div>
      </div>

      {s.kind === "strength" && (
        <>
          {MANUAL_ENTRY && <Link href={`/train/workout?i=${data.index}`} className="btn block"><IconPlay size={18} />{t("startWorkout")}</Link>}
          <p className="dim small" style={{ marginBlockStart: "var(--s4)" }}>{s.objective}</p>
          <Section id="ex" title={t("exercises")}>
            <div className="list">
              {s.exercises.map((e, k) => (
                <details key={k} className="li" style={{ display: "block" }}>
                  <summary style={{ display: "flex", alignItems: "center", gap: "var(--s3)", minHeight: 32 }}>
                    <span className="num" aria-hidden>{k + 1}</span>
                    <span className="body"><span className="t">{e.name}</span><span className="s">{fmtLast(e.name)}</span></span>
                    <span className="end ltr">{e.sets}×{e.reps}</span>
                  </summary>
                  <div className="prose" style={{ marginBlockStart: "var(--s2)" }}>
                    <p>{t("rir")} {e.rir} · {t("rest")} {e.restSec}{t("s")}</p>
                    {e.note && <p>{e.note}</p>}
                  </div>
                </details>
              ))}
            </div>
          </Section>
          <p className="note" style={{ marginBlockStart: "var(--s3)" }}>{s.purpose}</p>
          {!MANUAL_ENTRY && <p className="note">{t("liftRecordNote")}</p>}
        </>
      )}

      {s.kind === "run" && (
        <>
          <div className="stats">
            <div><div className="label">{t("minutes")}</div><div className="value">{s.durationMin}</div></div>
            <div><div className="label">{t("heartRate")}</div><div className="value ltr">{s.target.hrLow && s.target.hrHigh ? `${s.target.hrLow}–${s.target.hrHigh}` : s.target.zone}</div></div>
            <div><div className="label">{t("effort")}</div><div className="value ltr">{s.target.rpe}</div></div>
          </div>
          <Section id="obj" title={t("objective")}><p className="dim">{s.objective}</p></Section>
          <Section id="str" title={t("structure")}>
            <div className="list">
              <div className="li static"><span className="body"><span className="s">{t("warmup")}</span><span className="t">{s.warmup}</span></span></div>
              <div className="li static"><span className="body"><span className="s">{t("mainSet")}</span><span className="t">{s.main}</span></span></div>
              {s.recovery && <div className="li static"><span className="body"><span className="s">{t("recoveryBetween")}</span><span className="t">{s.recovery}</span></span></div>}
              <div className="li static"><span className="body"><span className="s">{t("cooldown")}</span><span className="t">{s.cooldown}</span></span></div>
            </div>
          </Section>
          <Section id="why" title={t("purpose")}><p className="dim">{s.purpose}</p></Section>
          <p className="note" style={{ marginBlockStart: "var(--s4)" }}>{t("runRecordNote")}</p>
        </>
      )}

      {s.kind === "mobility" && (
        <>
          <div className="list">
            {s.items.map((x, k) => <div key={k} className="li static"><span className="body"><span className="t">{x}</span></span></div>)}
          </div>
          <p className="note" style={{ marginBlockStart: "var(--s3)" }}>{s.purpose}</p>
        </>
      )}
    </main>
  );
}

export default function SessionPage() {
  const i = useQueryParam("i");
  if (i === undefined) return null;
  return <SessionDetail i={i ?? "0"} />;
}
