"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { translator, WEEKDAYS, type Locale } from "@/lib/i18n";
import type { Profile } from "@/lib/types";
import { api, postJson, refresh } from "@/lib/client";
import Loading from "@/components/Loading";
import Wordmark from "@/components/Wordmark";

/**
 * The Grill (§26): adaptive onboarding, one focused question at a time. Every step can be skipped; progress is kept
 * on the device so it can be resumed; answers go into the same profile as the Profile screen.
 */
const GOALS: Profile["goals"][number][] = ["running_performance", "race", "endurance", "strength", "build_muscle", "lose_fat", "general_fitness", "recovery"];
const STYLES: Profile["coachingStyle"][] = ["direct", "supportive", "analytical", "competitive", "minimal", "detailed"];
const KEY = "form_grill";

type Step = "name" | "body" | "goals" | "race" | "runDays" | "liftDays" | "time" | "equipment" | "avoid" | "style" | "connect";

export default function GrillPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("he");
  const [p, setP] = useState<Profile | null>(null);
  const [i, setI] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const [meR, profR] = await Promise.all([api("/me"), api("/profile")]);
      if (meR.ok) setLocale(((await meR.json()) as { locale: Locale }).locale);
      const prof = profR.ok ? ((await profR.json()) as { profile: Profile }).profile : null;
      let saved: { p?: Profile; i?: number } = {};
      try { saved = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { /* none */ }
      setP(saved.p ?? prof);
      setI(saved.i ?? 0);
    })();
  }, []);

  const runs = Boolean(p?.goals.some((g) => g === "race" || g === "running_performance" || g === "endurance"));
  const steps: Step[] = ["name", "body", "goals", ...(runs ? (["race"] as Step[]) : []), "runDays", "liftDays", "time", "equipment", "avoid", "style", "connect"];

  useEffect(() => { if (p) localStorage.setItem(KEY, JSON.stringify({ p, i })); }, [p, i]);

  if (!p) return <Loading />;
  const t = translator(locale);
  const days = WEEKDAYS[locale];
  const step = steps[Math.min(i, steps.length - 1)];
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => (x ? { ...x, [k]: v } : x));
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const last = i >= steps.length - 1;

  async function finish() {
    setSaving(true);
    const r = await postJson("/profile", p).catch(() => null);
    setSaving(false);
    if (r?.ok) { localStorage.removeItem(KEY); refresh(); router.replace("/"); }
  }

  const dayPicker = (value: number[], onChange: (v: number[]) => void) => (
    <div className="daypick">
      {days.map((d, k) => <button key={k} type="button" className="chip" aria-pressed={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k].sort())}>{d}</button>)}
    </div>
  );

  const q: Record<Step, { title: string; sub?: string; body: React.ReactNode }> = {
    name: { title: t("q_name"), body: <input className="input" autoFocus value={p.name === "Athlete" ? "" : p.name} onChange={(e) => set("name", e.target.value || "Athlete")} maxLength={60} /> },
    body: {
      title: t("q_body"), sub: t("q_bodySub"),
      body: (
        <div className="grid2">
          <div className="field"><label>{t("age")}</label><input className="input" inputMode="numeric" value={p.age ?? ""} onChange={(e) => set("age", num(e.target.value))} /></div>
          <div className="field"><label>{t("sex")}</label>
            <select className="input" value={p.sex ?? ""} onChange={(e) => set("sex", (e.target.value || undefined) as Profile["sex"])}>
              <option value="">—</option><option value="male">{t("male")}</option><option value="female">{t("female")}</option>
            </select>
          </div>
          <div className="field"><label>{t("height")}</label><input className="input" inputMode="decimal" value={p.heightCm ?? ""} onChange={(e) => set("heightCm", num(e.target.value))} /></div>
          <div className="field"><label>{t("weight")}</label><input className="input" inputMode="decimal" value={p.weightKg ?? ""} onChange={(e) => set("weightKg", num(e.target.value))} /></div>
        </div>
      ),
    },
    goals: {
      title: t("q_goals"),
      body: (
        <div className="chips">
          {GOALS.map((g) => {
            const k = p.goals.indexOf(g);
            return <button key={g} className="chip" aria-pressed={k >= 0} onClick={() => set("goals", k >= 0 ? (p.goals.length > 1 ? p.goals.filter((x) => x !== g) : p.goals) : [...p.goals, g])}>{k >= 0 ? `${k + 1}. ` : ""}{t(`goal_${g}`)}</button>;
          })}
        </div>
      ),
    },
    race: {
      title: t("q_race"), sub: t("q_raceSub"),
      body: (
        <div className="grid2">
          <div className="field"><label>{t("raceDistance")}</label><input className="input" inputMode="decimal" value={p.raceDistanceKm ?? ""} onChange={(e) => set("raceDistanceKm", num(e.target.value))} /></div>
          <div className="field"><label>{t("raceDate")}</label><input className="input" type="date" value={p.raceDate ?? ""} onChange={(e) => set("raceDate", e.target.value || undefined)} /></div>
        </div>
      ),
    },
    runDays: { title: t("q_runDays"), body: dayPicker(p.runDays, (v) => set("runDays", v)) },
    liftDays: { title: t("q_liftDays"), body: dayPicker(p.liftDays, (v) => set("liftDays", v)) },
    time: {
      title: t("q_time"),
      body: <div className="chips">{[30, 45, 60, 75, 90].map((m) => <button key={m} className="chip" aria-pressed={p.minutesPerDay === m} onClick={() => set("minutesPerDay", m)}><span className="ltr">{m}</span> {t("minutes")}</button>)}</div>,
    },
    equipment: {
      title: t("q_equipment"),
      body: <div className="chips">{(["full_gym", "home_dumbbells", "bodyweight"] as const).map((x) => <button key={x} className="chip" aria-pressed={p.equipment === x} onClick={() => set("equipment", x)}>{t(`eq_${x}`)}</button>)}</div>,
    },
    avoid: {
      title: t("q_avoid"), sub: t("q_avoidSub"),
      body: <input className="input" defaultValue={p.diet.avoid.join(", ")} onBlur={(e) => set("diet", { ...p.diet, avoid: e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20) })} />,
    },
    style: {
      title: t("q_style"),
      body: <div className="chips">{STYLES.map((x) => <button key={x} className="chip" aria-pressed={p.coachingStyle === x} onClick={() => set("coachingStyle", x)}>{t(`style_${x}`)}</button>)}</div>,
    },
    connect: { title: t("q_connect"), sub: t("q_connectSub"), body: <Link className="btn secondary block" href="/devices">{t("openIntegrations")}</Link> },
  };
  const cur = q[step];

  return (
    <main className="page bare" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <div className="row between" style={{ minHeight: 44 }}>
        <Wordmark size={22} />
        <span className="note">{t("stepOf", { a: Math.min(i, steps.length - 1) + 1, b: steps.length })}</span>
      </div>
      <div className="bar" style={{ marginBlock: "var(--s3) var(--s7)" }}><span style={{ width: `${((Math.min(i, steps.length - 1) + 1) / steps.length) * 100}%` }} /></div>
      {i === 0 && <p className="eyebrow" style={{ marginBlockEnd: "var(--s2)" }}>{t("grillTitle")}</p>}
      <h1 className="title" style={{ fontSize: 24 }}>{cur.title}</h1>
      {cur.sub && <p className="dim small" style={{ marginBlockStart: "var(--s2)" }}>{cur.sub}</p>}
      <div style={{ marginBlockStart: "var(--s5)" }}>{cur.body}</div>
      <div style={{ flex: 1 }} />
      <div className="stack" style={{ marginBlockStart: "var(--s7)" }}>
        <button className="btn block" disabled={saving} onClick={() => (last ? void finish() : setI(i + 1))}>{last ? t("finish") : t("next")}</button>
        <div className="row between">
          {i > 0 ? <button className="linkbtn" onClick={() => setI(i - 1)}>{t("back")}</button> : <span />}
          {!last && <button className="linkbtn" onClick={() => setI(i + 1)}>{t("skip")}</button>}
        </div>
        <p className="note center">{t("grillSaved")}</p>
      </div>
    </main>
  );
}
