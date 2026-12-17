"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "./I18n";
import type { Profile } from "@/lib/types";
import type { AiSettings } from "@/lib/ai-usage";
import { WEEKDAYS } from "@/lib/i18n";
import { cacheLocale, download, postJson, refresh, setDemoMode, signOut } from "@/lib/client";
import { Row } from "./ui";
import { IconHead, IconLink, IconSettings } from "./icons";

const GOALS: Profile["goals"][number][] = ["running_performance", "race", "endurance", "strength", "build_muscle", "lose_fat", "general_fitness", "recovery"];
const STYLES: Profile["coachingStyle"][] = ["direct", "supportive", "analytical", "competitive", "minimal", "detailed"];

export default function ProfileForm({ initial, locale, ai, spent, configured, isDemo }: { initial: Profile; locale: "he" | "en"; ai: AiSettings; spent: number; configured: { coaching: boolean; vision: boolean }; isDemo: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [p, setP] = useState<Profile>(initial);
  const [aiS, setAi] = useState<AiSettings>(ai);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const days = WEEKDAYS[locale];
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const numOrUndef = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const list = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20);

  async function saveAll() {
    setSaving(true);
    setMsg(null);
    const r1 = await postJson("/profile", p).catch(() => null);
    const r2 = await postJson("/settings/ai", aiS).catch(() => null);
    setSaving(false);
    if (r1?.ok && r2?.ok) { setMsg(t("profileSaved")); refresh(); }
    else setMsg(`${t("error")}: ${r1 ? (await r1.json().catch(() => ({}))).error ?? "" : ""}`);
  }

  const dayPicker = (value: number[], onChange: (v: number[]) => void) => (
    <div className="daypick">
      {days.map((d, i) => (
        <button key={i} type="button" className="chip" aria-pressed={value.includes(i)} onClick={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort())}>{d}</button>
      ))}
    </div>
  );

  return (
    <>
      <header className="screen-head row between" style={{ alignItems: "flex-end" }}>
        <h1 className="title">{t("profileTitle")}</h1>
        <div className="row" role="group" aria-label={t("language")}>
          {(["he", "en"] as const).map((l) => (
            <button key={l} className="chip" aria-pressed={locale === l} onClick={async () => { const r = await postJson("/locale", { locale: l }).catch(() => null); if (r?.ok) { cacheLocale(l); refresh(); } }}>{l === "he" ? "עברית" : "English"}</button>
          ))}
        </div>
      </header>

      <div className="list">
        <Row href="/devices" icon={<IconLink />} title={t("integrations")} sub={`${t("garmin")} · ${t("appleHealth")} · ${t("myFitnessPal")}`} />
        <Row href="/onboarding" icon={<IconHead />} title={t("coachingSetup")} sub={t("setupCoachingSub")} />
        <Row icon={<IconSettings />} title={t("appearance")} sub={t("appearanceAuto")} end={`${t("units")}: ${t("metricUnits")}`} />
      </div>

      <section className="section stack">
        <div className="section-head"><h2>{t("athlete")}</h2></div>
        <div className="field"><label>{t("name")}</label><input className="input" value={p.name} onChange={(e) => set("name", e.target.value)} maxLength={60} /></div>
        <div className="grid2">
          <div className="field"><label>{t("age")}</label><input className="input" inputMode="numeric" value={p.age ?? ""} onChange={(e) => set("age", numOrUndef(e.target.value))} /></div>
          <div className="field"><label>{t("sex")}</label>
            <select className="input" value={p.sex ?? ""} onChange={(e) => set("sex", (e.target.value || undefined) as Profile["sex"])}>
              <option value="">—</option><option value="male">{t("male")}</option><option value="female">{t("female")}</option>
            </select>
          </div>
          <div className="field"><label>{t("height")}</label><input className="input" inputMode="decimal" value={p.heightCm ?? ""} onChange={(e) => set("heightCm", numOrUndef(e.target.value))} /></div>
          <div className="field"><label>{t("weight")}</label><input className="input" inputMode="decimal" value={p.weightKg ?? ""} onChange={(e) => set("weightKg", numOrUndef(e.target.value))} /></div>
        </div>
        <div className="field"><label>{t("dailyActivity")}</label>
          <div className="row wrap">{(["sedentary", "light", "active"] as const).map((a) => <button key={a} className="chip" aria-pressed={p.dailyActivity === a} onClick={() => set("dailyActivity", a)}>{t(`act_${a}`)}</button>)}</div>
        </div>
        <div className="field"><label>{t("goals")}</label>
          <div className="row wrap">
            {GOALS.map((g) => {
              const idx = p.goals.indexOf(g);
              return (
                <button key={g} className="chip" aria-pressed={idx >= 0} onClick={() => set("goals", idx >= 0 ? (p.goals.length > 1 ? p.goals.filter((x) => x !== g) : p.goals) : [...p.goals, g])}>
                  {idx >= 0 ? `${idx + 1}. ` : ""}{t(`goal_${g}`)}
                </button>
              );
            })}
          </div>
        </div>
        {(p.goals.includes("race") || p.goals.includes("running_performance")) && (
          <div className="grid2">
            <div className="field"><label>{t("raceDistance")}</label><input className="input" inputMode="decimal" value={p.raceDistanceKm ?? ""} onChange={(e) => set("raceDistanceKm", numOrUndef(e.target.value))} /></div>
            <div className="field"><label>{t("raceDate")}</label><input className="input" type="date" value={p.raceDate ?? ""} onChange={(e) => set("raceDate", e.target.value || undefined)} /></div>
          </div>
        )}
      </section>

      <section className="section stack">
        <div className="section-head"><h2>{t("schedule")}</h2></div>
        <div className="field"><label>{t("runDays")}</label>{dayPicker(p.runDays, (v) => set("runDays", v))}</div>
        <div className="field"><label>{t("liftDays")}</label>{dayPicker(p.liftDays, (v) => set("liftDays", v))}</div>
        <div className="field"><label>{t("longRunDay")}</label>
          <div className="daypick">
            <button className="chip" aria-pressed={p.longRunDay === undefined} onClick={() => set("longRunDay", undefined)}>{t("none")}</button>
            {p.runDays.map((i) => <button key={i} className="chip" aria-pressed={p.longRunDay === i} onClick={() => set("longRunDay", i)}>{days[i]}</button>)}
          </div>
        </div>
        <div className="grid2">
          <div className="field"><label>{t("minutesPerDay")}</label><input className="input" inputMode="numeric" value={p.minutesPerDay} onChange={(e) => set("minutesPerDay", Number(e.target.value) || 60)} /></div>
          <div className="field"><label>{t("equipment")}</label>
            <select className="input" value={p.equipment} onChange={(e) => set("equipment", e.target.value as Profile["equipment"])}>
              {(["full_gym", "home_dumbbells", "bodyweight"] as const).map((x) => <option key={x} value={x}>{t(`eq_${x}`)}</option>)}
            </select>
          </div>
          <div className="field"><label>{t("maxHr")}</label><input className="input" inputMode="numeric" value={p.maxHr ?? ""} onChange={(e) => set("maxHr", numOrUndef(e.target.value))} /></div>
          <div className="field"><label>{t("restHr")}</label><input className="input" inputMode="numeric" value={p.restingHr ?? ""} onChange={(e) => set("restingHr", numOrUndef(e.target.value))} /></div>
        </div>
        <label className="toggle"><span>{t("doubles")}</span><input type="checkbox" className="switch" checked={p.doubleSessionsOk} onChange={(e) => set("doubleSessionsOk", e.target.checked)} /></label>
      </section>

      <section className="section stack">
        <div className="section-head"><h2>{t("dietTitle")}</h2></div>
        <div className="field"><label>{t("preferences")}</label><input className="input" defaultValue={p.diet.preferences.join(", ")} onBlur={(e) => set("diet", { ...p.diet, preferences: list(e.target.value) })} /></div>
        <div className="field"><label>{t("avoid")}</label><input className="input" defaultValue={p.diet.avoid.join(", ")} onBlur={(e) => set("diet", { ...p.diet, avoid: list(e.target.value) })} /></div>
        <div className="row wrap">{(["simple", "detailed"] as const).map((x) => <button key={x} className="chip" aria-pressed={p.diet.detail === x} onClick={() => set("diet", { ...p.diet, detail: x })}>{t(`detail_${x}`)}</button>)}</div>
        <div className="label-s">{t("mfpGoals")}</div>
        <div className="grid2">
          {(["kcal", "proteinG", "carbsG", "fatG"] as const).map((k) => (
            <div className="field" key={k}><label>{t(k === "kcal" ? "calories" : k === "proteinG" ? "protein" : k === "carbsG" ? "carbs" : "fat")}</label>
              <input className="input" inputMode="numeric" value={p.mfpGoals?.[k] ?? ""} onChange={(e) => set("mfpGoals", { ...(p.mfpGoals ?? {}), [k]: numOrUndef(e.target.value) })} /></div>
          ))}
        </div>
        <div className="field"><label>{t("coachStyle")}</label>
          <div className="row wrap">{STYLES.map((x) => <button key={x} className="chip" aria-pressed={p.coachingStyle === x} onClick={() => set("coachingStyle", x)}>{t(`style_${x}`)}</button>)}</div>
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>{t("aiTitle")}</h2><span className="xs muted num">{t("spent", { v: spent.toFixed(2) })}</span></div>
        {([["coaching", t("aiCoaching"), configured.coaching], ["mealPhoto", t("aiPhoto"), configured.vision], ["labelAi", t("aiLabel"), configured.vision], ["textParse", t("aiText"), configured.vision]] as const).map(([k, label, ok]) => (
          <label className="toggle" key={k}>
            <span>{label}{!ok && <span className="xs muted"> · {t("notConfigured")}</span>}</span>
            <input type="checkbox" className="switch" checked={aiS[k]} disabled={!ok} onChange={(e) => setAi({ ...aiS, [k]: e.target.checked })} />
          </label>
        ))}
        <div className="field" style={{ marginBlockStart: 8 }}><label>{t("monthlyLimit")}</label><input className="input" inputMode="decimal" value={aiS.monthlyLimitUsd} onChange={(e) => setAi({ ...aiS, monthlyLimitUsd: Number(e.target.value) || 0 })} /></div>
      </section>

      <button className="btn block" onClick={saveAll} disabled={saving}>{saving ? t("saving") : t("saveProfile")}</button>
      {msg && <p className="small" style={{ textAlign: "center", margin: 0 }}>{msg}</p>}

      <section className="section stack">
        <div className="section-head"><h2>{t("privacyTitle")}</h2></div>
        <p className="small" style={{ margin: 0, color: "var(--ink-2)" }}>{t("privacyText")}</p>
        <div className="row wrap">
          <button className="btn small ghost" onClick={() => void download("/data/export")}>{t("exportData")}</button>
          <button className="btn small danger" onClick={async () => {
            const c = window.prompt(t("deleteConfirm"));
            if (c !== "DELETE") return;
            const r = await postJson("/data/delete", { confirm: c }).catch(() => null);
            if (r?.ok) refresh();
          }}>{t("deleteData")}</button>
        </div>
        <hr className="divider" />
        <div className="row between">
          <span className="small">{t("demoMode")}</span>
          <button className="btn small secondary" onClick={() => { setDemoMode(!isDemo); router.push("/"); refresh(); }}>{isDemo ? t("demoOff") : t("demoOn")}</button>
        </div>
        <button className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={async () => { await signOut(); setDemoMode(false); router.replace("/login"); }}>{t("logout")}</button>
      </section>
    </>
  );
}
