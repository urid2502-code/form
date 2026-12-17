"use client";
import Link from "next/link";
import { translator, type Locale } from "@/lib/i18n";
import type { TodayView } from "@/lib/today";
import type { Session as PlanSession } from "@/lib/engine/plan-types";
import type { Factor } from "@/lib/engine/readiness";
import { useApi } from "@/lib/client";
import { Ring, Spark, relTime, statusColor } from "@/components/ui";
import Modify from "@/components/today/Modify";
import DemoBanner from "@/components/DemoBanner";
import ActionButton from "@/components/ActionButton";
import Loading from "@/components/Loading";
import { IconLift, IconRun, IconStretch } from "@/components/icons";

function greeting(locale: Locale) {
  const t = translator(locale);
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date()));
  return h < 12 ? t("greetingMorning") : h < 18 ? t("greetingAfternoon") : t("greetingEvening");
}

function fmtFactor(f: Factor, locale: Locale): { value: string; ctx: string | null } {
  const t = translator(locale);
  const one = (x: number) => (Math.round(x * 10) / 10).toString();
  switch (f.key) {
    case "sleep": return { value: `${one(f.today!)} ${t("hours")}`, ctx: f.baselineMean !== null ? t("usual", { v: `${one(f.baselineMean)} ${t("hours")}` }) : null };
    case "hrv": return { value: `${Math.round(f.today!)} ${t("ms")}`, ctx: t("usual", { v: `${Math.round(f.baselineMean!)} ${t("ms")}` }) };
    case "rhr": return { value: `${Math.round(f.today!)} ${t("bpm")}`, ctx: t("usual", { v: `${Math.round(f.baselineMean!)} ${t("bpm")}` }) };
    case "load": return { value: f.today !== null ? `×${f.today.toFixed(2)}` : "—", ctx: null };
    default: return { value: "", ctx: null };
  }
}

function SessionView({ s, locale }: { s: PlanSession; locale: Locale }) {
  const t = translator(locale);
  const color = s.kind === "run" ? "var(--pace)" : s.kind === "strength" ? "var(--atlas)" : "var(--reset)";
  const icon = s.kind === "run" ? <IconRun size={18} /> : s.kind === "strength" ? <IconLift size={18} /> : <IconStretch size={18} />;
  const meta = s.kind === "run"
    ? `${s.durationMin} ${t("minutes")} · ${s.target.zone}${s.target.hrLow && s.target.hrHigh ? ` · ${s.target.hrLow}–${s.target.hrHigh} ${t("bpm")}` : ""} · RPE ${s.target.rpe}`
    : s.kind === "strength" ? `${s.durationMin} ${t("minutes")} · ${s.exercises.length} × ${s.exercises[0]?.rir ?? ""} ${t("rir")}` : `${s.durationMin} ${t("minutes")}`;
  return (
    <details className="session">
      <summary>
        <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
          <div className="kind" style={{ background: color }}>{icon}</div>
          <div className="grow">
            <h3>{s.title}</h3>
            <div className="meta num">{meta}</div>
            {s.kind !== "mobility" && <div className="small" style={{ marginBlockStart: 4, color: "var(--ink-2)" }}>{s.objective}</div>}
          </div>
        </div>
      </summary>
      {s.kind === "run" && (
        <dl className="kv">
          <dt>{t("warmup")}</dt><dd>{s.warmup}</dd>
          <dt>{t("mainSet")}</dt><dd>{s.main}</dd>
          {s.recovery ? <><dt>{t("recoveryBetween")}</dt><dd>{s.recovery}</dd></> : null}
          <dt>{t("cooldown")}</dt><dd>{s.cooldown}</dd>
          <dt>{t("purpose")}</dt><dd>{s.purpose}</dd>
        </dl>
      )}
      {s.kind === "strength" && (
        <div style={{ marginBlockStart: 12 }}>
          {s.exercises.map((e, i) => (
            <div className="ex" key={i}>
              <span>{e.name}</span>
              <span className="num muted">{e.sets} × {e.reps} · {e.rir} {t("rir")} · {e.restSec}{t("s")}</span>
            </div>
          ))}
          <p className="small muted" style={{ marginBlockEnd: 0 }}>{s.purpose}</p>
        </div>
      )}
      {s.kind === "mobility" && (
        <ul className="small" style={{ paddingInlineStart: 18, marginBlockEnd: 0 }}>
          {s.items.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      )}
    </details>
  );
}

export default function TodayPage() {
  const { data, error, reload } = useApi<{ isDemo: boolean; view: TodayView }>("/view/today");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const s = { isDemo: data.isDemo };
  const view = data.view;
  const { ctx, result, targets, remaining } = view;
  const locale = ctx.locale;
  const t = translator(locale);
  const r = ctx.readiness;
  const plan = result.plan;
  const dir = locale === "he" ? "rtl" : "ltr";
  const dateLabel = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jerusalem" }).format(new Date());
  const hasPhysio = ctx.today.sleepH !== null || ctx.today.hrvMs !== null || ctx.today.rhrBpm !== null;
  const intake = ctx.nutrition.intake;
  const statusKey = `status${r.status.charAt(0).toUpperCase()}${r.status.slice(1)}`;
  const firstName = ctx.profile.name && ctx.profile.name !== "Athlete" ? ctx.profile.name : "";

  return (
    <main className="page stack">
      {s.isDemo && <DemoBanner />}
      <header className="header">
        <div>
          <h1>{greeting(locale)}{firstName ? `, ${firstName}` : ""}</h1>
          <div className="date">{dateLabel}</div>
        </div>
        <div className="row">
          {s.isDemo && <span className="badge demo">{t("demoBadge")}</span>}
          <span className="badge"><span className="dot" style={{ color: view.lastSync ? "var(--good)" : "var(--muted)" }} />{relTime(view.lastSync, locale)}</span>
        </div>
      </header>

      {/* Readiness */}
      <section className="card" aria-labelledby="rd">
        <div className="card-title"><h2 id="rd">{t("readiness")}</h2><span className="xs muted">{t("confidence")}: {t(`conf${r.confidence.charAt(0).toUpperCase()}${r.confidence.slice(1)}`)}</span></div>
        <div className="row" style={{ gap: 18, alignItems: "center" }}>
          <div className="ring">
            <Ring value={r.score} color={statusColor(r.status)} />
            <div className="value"><div><b className="num">{r.score ?? "—"}</b></div></div>
          </div>
          <div className="grow">
            <p className="status-line">{r.score === null ? t("readinessNoScore") : t(statusKey)}</p>
            <p className="small muted" style={{ margin: 0 }}>{plan.explanation.why}</p>
          </div>
        </div>
        {r.factors.filter((f) => f.key !== "subjective" && f.today !== null).length > 0 && (
          <div style={{ marginBlockStart: 14 }}>
            {r.factors.filter((f) => f.key !== "subjective" && f.today !== null).map((f) => {
              const v = fmtFactor(f, locale);
              const pct = Math.max(4, Math.min(100, 50 + f.component * 20));
              return (
                <div className="factor" key={f.key}>
                  <span className="name">{t(`factor_${f.key}`)}</span>
                  <span className="val">{v.value}</span>
                  <div className="bar"><span style={{ width: `${pct}%`, background: f.component < -0.5 ? "var(--warn)" : f.component > 0.5 ? "var(--good)" : "var(--ink-2)" }} /></div>
                  {v.ctx && <span className="ctx">{v.ctx}</span>}
                </div>
              );
            })}
          </div>
        )}
        {r.missing.filter((m) => m !== "subjective").length > 0 && (
          <p className="xs muted" style={{ marginBlockEnd: 0 }}>{t("missingData", { list: r.missing.filter((m) => m !== "subjective").map((m) => t(`factor_${m}`)).join(", ") })}</p>
        )}
        <p className="xs muted" style={{ marginBlockEnd: 0 }}>{t("readinessDisclaimer")}</p>
        {ctx.conflicts.slice(0, 1).map((c) => (
          <p key={c.metric} className="xs" style={{ color: "var(--warn)", marginBlockEnd: 0 }}>{t("dataConflict", { m: t(`factor_${c.metric === "rhr_bpm" ? "rhr" : c.metric === "hrv_ms" ? "hrv" : "sleep"}`), s: t(`src_${c.values[0].source}`) })}</p>
        ))}
      </section>

      {!hasPhysio && !s.isDemo && <div className="banner info">{t("connectHint")}</div>}

      {/* Plan */}
      <section className="card" aria-labelledby="plan">
        <div className="card-title"><h2 id="plan">{t("todaysPlan")}</h2></div>
        <div className="stack" style={{ gap: 0 }}>
          {plan.sessions.map((x, i) => <SessionView key={i} s={x} locale={locale} />)}
        </div>
        <div className="explain section-gap">
          <p><b>{t("how")}: </b>{plan.explanation.how}</p>
          <p><b>{t("ifChanges")}: </b>{plan.explanation.ifChanges}</p>
        </div>
        {plan.alternatives.length > 0 && (
          <details>
            <summary className="small" style={{ color: "var(--info)" }}>{t("alternatives")}</summary>
            <ul className="small" style={{ paddingInlineStart: 18 }}>
              {plan.alternatives.map((a, i) => <li key={i}><b>{a.label}</b> — {a.summary}</li>)}
            </ul>
          </details>
        )}
        <div className="engine">
          <span className="dot" style={{ color: result.engine === "ai" ? "var(--good)" : "var(--muted)" }} />
          <span>{result.engine === "ai" ? t("engineAi") : `${t("engineRules")} · ${t(`engineRulesWhy_${result.engineNote === "cached" || result.engineNote === "ai_ok" ? "ai_not_configured" : result.engineNote}`)}`}</span>
          {result.safety.replacedWithRules || result.safety.textFixes.length ? <span>· {t("engineSafety")}</span> : null}
        </div>
      </section>

      <Modify initial={ctx.modifiers} pain={Boolean(ctx.checkin?.painOrIllness)} />

      {/* Head coach */}
      <section className="card">
        <div className="coach">
          <div className="avatar form">F</div>
          <div className="grow">
            <div className="xs muted" style={{ marginBlockEnd: 4 }}>{t("headCoach")}</div>
            <p className="quote">{plan.coachMessage}</p>
          </div>
        </div>
        {plan.specialistNotes.length > 0 && (
          <details className="section-gap">
            <summary className="small" style={{ color: "var(--info)" }}>{t("teamNotes")}</summary>
            <div className="stack section-gap">
              {plan.specialistNotes.map((n, i) => (
                <div className="coach" key={i}>
                  <div className={`avatar ${n.coach}`}>{n.coach[0].toUpperCase()}</div>
                  <div className="grow"><div className="xs muted">{t(`coach_${n.coach}`)}</div><div className="small">{n.note}</div></div>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      {/* Nutrition */}
      <section className="card" aria-labelledby="nu">
        <div className="card-title">
          <h2 id="nu">{t("nutrition")}</h2>
          <Link href="/nutrition" className="xs" style={{ color: "var(--info)", textDecoration: "none" }}>{t("tabNutrition")} ›</Link>
        </div>
        {targets ? (
          <>
            <div className="kcal-big">
              <b>{intake.kcal !== null ? Math.round(intake.kcal) : "—"}</b>
              <span className="small muted num">/ {targets.kcal} {t("calories")}</span>
            </div>
            <div className="xs muted" style={{ marginBlockEnd: 12 }}>
              {intake.kcal === null ? t("notLogged") : remaining && remaining.kcal !== null ? (remaining.kcal >= 0 ? t("left", { v: remaining.kcal }) : t("over", { v: -remaining.kcal })) : ""}
              {" · "}{t("targetsFormNote")}
            </div>
            <div className="macros">
              {([["protein", intake.proteinG, targets.proteinG, "g"], ["carbs", intake.carbsG, targets.carbsG, "g"], ["fat", intake.fatG, targets.fatG, "g"], ["water", intake.waterMl !== null ? intake.waterMl / 1000 : null, targets.waterMl / 1000, "L"]] as const).map(([k, got, tg, u]) => (
                <div className="macro" key={k}>
                  <div className="label">{t(k)}</div>
                  <div className="amount">{got !== null ? (u === "L" ? got.toFixed(1) : Math.round(got)) : "—"}</div>
                  <div className="of"><span className="ltr">/ {u === "L" ? tg.toFixed(1) + " L" : tg + " g"}</span></div>
                </div>
              ))}
            </div>
            {view.targetsStatus === "proposed" && (
              <div className="banner info section-gap">
                <span className="small">{t("targetsProposed")}: {targets.baseKcal} {t("calories")}</span>
                <ActionButton url="/targets/approve" label={t("approve")} />
              </div>
            )}
            {(plan.nutrition.preWorkout || plan.nutrition.postWorkout) && (
              <div className="explain section-gap">
                {plan.nutrition.preWorkout && <p><b>{t("preWorkout")}: </b>{plan.nutrition.preWorkout}</p>}
                {plan.nutrition.postWorkout && <p><b>{t("postWorkout")}: </b>{plan.nutrition.postWorkout}</p>}
                <p className="muted">{plan.nutrition.note}</p>
              </div>
            )}
            {plan.nutrition.nextMeals.length > 0 && (
              <div className="section-gap">
                <div className="label-s">{t("nextMeal")} · {t("estimated")}</div>
                {plan.nutrition.nextMeals.map((m, i) => (
                  <div className="ex" key={i}><span>{m.name} <span className="muted xs">({m.when})</span></span><span className="num muted">~{m.kcal} · P{m.proteinG}</span></div>
                ))}
              </div>
            )}
          </>
        ) : <p className="small muted" style={{ margin: 0 }}>{t("noTargets")}</p>}
      </section>

      {/* Recovery */}
      <section className="card" aria-labelledby="rc">
        <div className="card-title"><h2 id="rc">{t("recovery")}</h2><span className="xs muted">{t("last14")}</span></div>
        <div className="metrics">
          <div className="metric">
            <div className="label">{t("sleep")}</div>
            <div className="v num">{ctx.today.sleepH ?? "—"}<small>{t("hours")}</small></div>
            <div className="ctx">{ctx.baselines.sleepH ? t("usual", { v: ctx.baselines.sleepH }) : t("noData")}</div>
            <Spark points={view.sleepTrend} color="var(--reset)" dir={dir} />
          </div>
          <div className="metric">
            <div className="label">{t("hrv")}</div>
            <div className="v num">{ctx.today.hrvMs !== null ? Math.round(ctx.today.hrvMs) : "—"}<small>{t("ms")}</small></div>
            <div className="ctx">{ctx.baselines.hrvMs ? t("usual", { v: ctx.baselines.hrvMs }) : t("noData")}</div>
            <Spark points={view.hrvTrend} color="var(--reset)" dir={dir} />
          </div>
          <div className="metric">
            <div className="label">{t("rhr")}</div>
            <div className="v num">{ctx.today.rhrBpm !== null ? Math.round(ctx.today.rhrBpm) : "—"}<small>{t("bpm")}</small></div>
            <div className="ctx">{ctx.baselines.rhrBpm ? t("usual", { v: ctx.baselines.rhrBpm }) : t("noData")}</div>
          </div>
        </div>
        <p className="small" style={{ marginBlockEnd: 0, color: "var(--ink-2)" }}>{plan.recovery.note}</p>
      </section>
    </main>
  );
}
