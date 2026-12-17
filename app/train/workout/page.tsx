"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { StrengthSession } from "@/lib/engine/plan-types";
import { api, refresh } from "@/lib/client";
import { finishWorkout, getActive, setActive, type ActiveWorkout } from "@/lib/workout-queue";
import { useI18n } from "@/components/I18n";
import Loading from "@/components/Loading";
import { Back } from "@/components/ui";
import { useQueryParam } from "@/components/useQueryParam";
import { IconCheck } from "@/components/icons";

interface SessionData { locale: Locale; date: string; index: number; session: StrengthSession | { kind: "run" | "mobility" }; last: Record<string, { sets: { weightKg: number | null; reps: number }[] }> }

const firstInt = (s: string) => Number(/\d+/.exec(s)?.[0] ?? 8);

function Stepper({ value, onChange, step, min = 0, label }: { value: number; onChange: (v: number) => void; step: number; min?: number; label: string }) {
  return (
    <div className="field" style={{ alignItems: "center" }}>
      <label>{label}</label>
      <div className="stepper" style={{ direction: "ltr" }}>
        <button type="button" aria-label="−" onClick={() => onChange(Math.max(min, Math.round((value - step) * 10) / 10))}>−</button>
        <input inputMode="decimal" aria-label={label} value={value} onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); if (Number.isFinite(n) && n >= min) onChange(n); }} />
        <button type="button" aria-label="+" onClick={() => onChange(Math.round((value + step) * 10) / 10)}>+</button>
      </div>
    </div>
  );
}

function Player({ i }: { i: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<SessionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [w, setW] = useState<ActiveWorkout | null>(null);
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(8);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState<{ sets: number; saved: boolean } | null>(null);

  // The workout keeps running from localStorage, even with no connection.
  useEffect(() => {
    const active = getActive();
    if (active && String(active.sessionIndex) === i) { setW(active); return; }
    api(`/view/session?i=${encodeURIComponent(i)}`).then(async (r) => {
      if (!r.ok) { setError(String(r.status)); return; }
      setData((await r.json()) as SessionData);
    }).catch(() => setError("network"));
  }, [i]);

  useEffect(() => {
    if (w || !data || data.session.kind !== "strength") return;
    const s = data.session;
    const fresh: ActiveWorkout = {
      workoutId: crypto.randomUUID(), sessionIndex: data.index, date: data.date, title: s.title, startedAt: new Date().toISOString(),
      exercises: s.exercises.map((e) => ({ name: e.name, sets: e.sets, reps: e.reps, rir: e.rir, restSec: e.restSec })), ex: 0, set: 0, log: [], restUntil: null,
    };
    setW(fresh);
    setActive(fresh);
  }, [data, w]);

  const ex = w?.exercises[w.ex];
  const lastFor = useCallback((name: string) => data?.last[name]?.sets ?? null, [data]);

  // Pre-fill: the previous set in this workout, else last time's matching set, else the target reps and no weight.
  useEffect(() => {
    if (!w || !ex) return;
    const prev = [...w.log].reverse().find((s) => s.exercise === ex.name);
    const lastTime = lastFor(ex.name)?.[w.set] ?? lastFor(ex.name)?.[0];
    setWeight(prev?.weightKg ?? lastTime?.weightKg ?? 0);
    setReps(prev?.reps ?? lastTime?.reps ?? firstInt(ex.reps));
  }, [w?.ex, w?.set]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!w?.restUntil) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [w?.restUntil]);

  const update = (next: ActiveWorkout) => { setW(next); setActive(next); };

  const finish = async (cur: ActiveWorkout) => {
    if (!cur.log.length) { setActive(null); window.history.back(); return; }
    const saved = await finishWorkout({ workoutId: cur.workoutId, title: cur.title, date: cur.date, startedAt: cur.startedAt, finishedAt: new Date().toISOString(), sets: cur.log });
    setDone({ sets: cur.log.length, saved });
    refresh();
  };

  const completeSet = () => {
    if (!w || !ex) return;
    if ("vibrate" in navigator) navigator.vibrate?.(10);
    const log = [...w.log, { exercise: ex.name, setIndex: w.set, weightKg: weight > 0 ? weight : null, reps, completedAt: new Date().toISOString() }];
    const lastSet = w.set + 1 >= ex.sets;
    const lastEx = w.ex + 1 >= w.exercises.length;
    if (lastSet && lastEx) { void finish({ ...w, log }); return; }
    update({ ...w, log, ex: lastSet ? w.ex + 1 : w.ex, set: lastSet ? 0 : w.set + 1, restUntil: Date.now() + ex.restSec * 1000 });
    setNow(Date.now());
  };

  const nextName = useMemo(() => (w && ex ? (w.set + 1 < ex.sets ? ex.name : w.exercises[w.ex + 1]?.name ?? null) : null), [w, ex]);

  if (done) {
    return (
      <main className="page bare" style={{ display: "grid", placeItems: "center", minHeight: "80dvh" }}>
        <div className="stack center" style={{ alignItems: "center" }}>
          <span className="accent"><IconCheck size={40} /></span>
          <h1 className="title">{t("workoutDone")}</h1>
          <p className="dim">{t("setsDone", { n: done.sets })}</p>
          <p className="note">{done.saved ? t("workoutSaved") : t("workoutQueued")}</p>
          <Link href="/" className="btn" style={{ marginBlockStart: "var(--s4)" }}>{t("tabToday")}</Link>
        </div>
      </main>
    );
  }
  if (error) return <Loading error={error} />;
  if (data && data.session.kind !== "strength") return <main className="page bare"><Back href={`/train/session?i=${i}`} label={t("back")} /></main>;
  if (!w || !ex) return <Loading />;

  const resting = w.restUntil !== null && w.restUntil > now;
  const remaining = resting ? Math.ceil((w.restUntil! - now) / 1000) : 0;
  const last = lastFor(ex.name);

  return (
    <main className="page bare">
      <div className="row between">
        <Back href={`/train/session?i=${i}`} label={t("exitWorkout")} />
        <button className="linkbtn" onClick={() => void finish(w)}>{t("finishWorkout")}</button>
      </div>
      <div className="eyebrow" style={{ marginBlockStart: "var(--s3)" }}>{w.title}</div>

      {resting ? (
        <section className="player" style={{ marginBlockStart: "var(--s7)" }} aria-live="polite">
          <div className="eyebrow center">{t("restTimer")}</div>
          <div className="timer ltr" style={{ display: "block" }}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</div>
          {nextName && <p className="center dim">{t("nextUp", { v: nextName })}</p>}
          <button className="btn secondary block" onClick={() => update({ ...w, restUntil: null })}>{t("skipRest")}</button>
        </section>
      ) : (
        <section className="player" style={{ marginBlockStart: "var(--s5)" }}>
          <div>
            <h1 className="current">{ex.name}</h1>
            <div className="setinfo">{t("setOf", { a: w.set + 1, b: ex.sets })} · <span className="ltr">{ex.reps}</span> · {t("rir")} {ex.rir}</div>
            <div className="note" style={{ marginBlockStart: "var(--s1)" }}>
              {last ? t("lastTime", { v: last.map((x) => `${x.weightKg ?? t("bodyweight")}×${x.reps}`).join(", ") }) : t("firstTime")}
            </div>
          </div>
          <div className="row" style={{ justifyContent: "space-around" }}>
            <Stepper label={t("weightKg")} value={weight} onChange={setWeight} step={2.5} />
            <Stepper label={t("reps")} value={reps} onChange={(v) => setReps(Math.round(v))} step={1} />
          </div>
          <button className="btn block" onClick={completeSet}>{t("completeSet")}</button>
          <div className="list">
            {w.exercises.map((e, k) => {
              const n = w.log.filter((s) => s.exercise === e.name).length;
              return (
                <div key={k} className="li static" aria-current={k === w.ex ? "step" : undefined}>
                  <span className="body"><span className="t" style={{ color: k === w.ex ? "var(--accent)" : undefined }}>{e.name}</span></span>
                  <span className="end ltr">{n}/{e.sets}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

export default function WorkoutPage() {
  const i = useQueryParam("i");
  if (i === undefined) return null;
  return <Player i={i ?? "0"} />;
}
