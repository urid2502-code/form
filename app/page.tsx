"use client";
import Link from "next/link";
import { translator } from "@/lib/i18n";
import type { TodayView } from "@/lib/today";
import { useApi } from "@/lib/client";
import AppHeader from "@/components/AppHeader";
import DemoBanner from "@/components/DemoBanner";
import ActionButton from "@/components/ActionButton";
import Loading from "@/components/Loading";
import { Bar, Ring, Row, Section } from "@/components/ui";
import { greeting, sessionIcon, sessionMeta } from "@/components/session";
import { IconHead, IconLink, IconPulse } from "@/components/icons";

export default function TodayPage() {
  const { data, error, reload } = useApi<{ isDemo: boolean; view: TodayView; profileExists: boolean }>("/view/today");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const { view, isDemo } = data;
  const { ctx, result, targets } = view;
  const locale = ctx.locale;
  const t = translator(locale);
  const r = ctx.readiness;
  const plan = result.plan;
  const intake = ctx.nutrition.intake;
  const name = ctx.profile.name && ctx.profile.name !== "Athlete" ? ctx.profile.name : "";
  const dateLabel = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jerusalem" }).format(new Date());
  const statusKey = `status${r.status.charAt(0).toUpperCase()}${r.status.slice(1)}`;
  const hasPhysio = ctx.today.sleepH !== null || ctx.today.hrvMs !== null || ctx.today.rhrBpm !== null;
  const sleep = ctx.today.sleepH;

  return (
    <main className="page">
      <AppHeader />
      {isDemo && <DemoBanner />}

      <div className="screen-head">
        <div className="eyebrow">{dateLabel}</div>
        <h1 className="greeting">{name ? t("greetingName", { g: greeting(locale), n: name }) : t("greetingPlain", { g: greeting(locale) })}</h1>
      </div>

      {!data.profileExists && !isDemo && (
        <div className="list" style={{ marginBlockEnd: "var(--s6)" }}>
          <Row href="/onboarding" icon={<IconHead />} accentIcon title={t("setupCoaching")} sub={t("setupCoachingSub")} />
        </div>
      )}

      {/* Readiness */}
      <section aria-labelledby="rd">
        <div className="readiness">
          <div>
            <div className="eyebrow" id="rd">{t("readiness")}</div>
            <div className="big" style={{ marginBlockStart: "var(--s2)" }}>
              <span className="accent">{r.score ?? "—"}</span>{r.score !== null && <small>{t("outOf100")}</small>}
            </div>
            <div className="status">{r.score === null ? t("readinessNoScore") : t(statusKey)}</div>
          </div>
          <Ring value={r.score} size={88} stroke={6}><IconPulse size={30} /></Ring>
        </div>
        <div className="stats" role="list">
          <div role="listitem">
            <div className="label">{t("sleep")}</div>
            <div className="value">{sleep !== null ? <span className="ltr">{Math.floor(sleep)}:{String(Math.round((sleep % 1) * 60)).padStart(2, "0")}</span> : "—"}<small>{t("hours")}</small></div>
          </div>
          <div role="listitem">
            <div className="label">{t("hrv")}</div>
            <div className="value">{ctx.today.hrvMs !== null ? Math.round(ctx.today.hrvMs) : "—"}<small>{t("ms")}</small></div>
          </div>
          <div role="listitem">
            <div className="label">{t("rhr")}</div>
            <div className="value">{ctx.today.rhrBpm !== null ? Math.round(ctx.today.rhrBpm) : "—"}<small>{t("bpm")}</small></div>
          </div>
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>
          {r.missing.filter((m) => m !== "subjective").length > 0
            ? t("missingData", { list: r.missing.filter((m) => m !== "subjective").map((m) => t(`factor_${m}`)).join(", ") })
            : t("formEstimate")}
        </p>
      </section>

      {!hasPhysio && !isDemo && (
        <div className="list" style={{ marginBlockStart: "var(--s4)" }}>
          <Row href="/devices" icon={<IconLink />} title={t("integrations")} sub={t("connectHint")} />
        </div>
      )}

      {/* Plan */}
      <Section id="plan" title={t("todaysPlan")} meta={<span className="meta">{plan.sessions.length === 1 ? t("oneSession") : plan.sessions.length ? t("sessionsCount", { n: plan.sessions.length }) : ""}</span>}>
        <div className="list">
          {plan.sessions.length === 0 && <div className="empty">{t("restToday")}</div>}
          {plan.sessions.map((s, i) => (
            <Row key={i} href={`/train/session?i=${i}`} icon={sessionIcon(s)} kind={t(`kind_${s.kind}`)} title={s.title} sub={sessionMeta(s, t)} />
          ))}
        </div>
      </Section>

      {/* Fuel */}
      <Section id="fuel" title={t("fuel")} meta={<Link className="meta" href="/log">{t("tabLog")}</Link>}>
        {targets ? (
          <>
            <div className="big" style={{ fontSize: 34 }}>
              {intake.kcal !== null ? Math.round(intake.kcal).toLocaleString("en-US") : "0"}
              <small>/ {targets.kcal.toLocaleString("en-US")} {t("kcal")}</small>
            </div>
            <div style={{ marginBlock: "var(--s3) var(--s2)" }}><Bar value={intake.kcal} max={targets.kcal} thick /></div>
            {([["protein", intake.proteinG, targets.proteinG], ["carbs", intake.carbsG, targets.carbsG], ["fat", intake.fatG, targets.fatG]] as const).map(([k, got, tg]) => (
              <div className="macro-row" key={k}>
                <span>{t(k)}</span>
                <span className="v ltr">{got !== null ? Math.round(got) : 0} <small>/ {tg} g</small></span>
                <Bar value={got} max={tg} />
              </div>
            ))}
            {intake.kcal === null && <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("notLogged")} · {t("targetsFormNote")}</p>}
            {view.targetsStatus === "proposed" && (
              <div className="banner" style={{ marginBlockStart: "var(--s3)" }}>
                <span>{t("targetsProposed")}: <span className="ltr">{targets.baseKcal} {t("kcal")}</span></span>
                <ActionButton url="/targets/approve" label={t("approve")} className="btn small" />
              </div>
            )}
          </>
        ) : <p className="empty">{t("noTargets")}</p>}
      </Section>

      {/* Head coach */}
      <Section id="coach" title={t("headCoachTitle")}>
        <p className="quote">{plan.coachMessage}</p>
        <p className="note" style={{ marginBlockStart: "var(--s3)" }}>
          {result.engine === "ai" ? t("engineAi") : `${t("engineRules")} · ${t(`engineRulesWhy_${result.engineNote === "cached" || result.engineNote === "ai_ok" ? "ai_not_configured" : result.engineNote}`)}`}
          {result.safety.replacedWithRules || result.safety.textFixes.length ? ` · ${t("engineSafety")}` : ""}
        </p>
        <div className="list" style={{ marginBlockStart: "var(--s3)" }}>
          <Row href="/coaches" icon={<IconHead />} title={t("coachesTitle")} sub={plan.headline} />
        </div>
      </Section>
    </main>
  );
}
