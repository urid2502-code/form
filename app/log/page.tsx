"use client";
import { useState } from "react";
import type { TodayView } from "@/lib/today";
import { translator } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import AppHeader from "@/components/AppHeader";
import DemoBanner from "@/components/DemoBanner";
import ActionButton from "@/components/ActionButton";
import DeleteMeal from "@/components/DeleteMeal";
import Loading from "@/components/Loading";
import FoodLogger from "@/components/FoodLogger";
import CheckIn from "@/components/CheckIn";
import { Bar, relTime, Section } from "@/components/ui";
import { IconLink, IconPlus } from "@/components/icons";
import { MANUAL_ENTRY } from "@/lib/features";
import Link from "next/link";

interface FormMeal { meal_id: string; meal: string; name: string; grams: number | string; kcal: number | string; verified: boolean }
const SLOTS = ["breakfast", "lunch", "dinner", "snacks"] as const;

export default function LogPage() {
  const { data, error, reload } = useApi<{ isDemo: boolean; view: TodayView; formMeals: FormMeal[] }>("/view/nutrition");
  const [adding, setAdding] = useState(false);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const { view, isDemo, formMeals } = data;
  const { ctx, targets } = view;
  const t = translator(ctx.locale);
  const intake = ctx.nutrition.intake;
  const mfp = ctx.sources.find((x) => x.provider === "myfitnesspal");
  const srcName = (src: string | null) => (src === "mixed" ? t("sourceMixed") : src ? t(`src_${src}`) : "—");

  // FORM's own meals grouped by meal, plus meal totals from other apps (already deduplicated by the engine).
  const byMeal = new Map<string, FormMeal[]>();
  for (const m of formMeals) (byMeal.get(m.meal_id) ?? byMeal.set(m.meal_id, []).get(m.meal_id)!).push(m);
  const formBySlot = (slot: string) => [...byMeal.entries()].filter(([, rows]) => rows[0].meal === slot);
  const otherBySlot = (slot: string) => intake.meals.filter((m) => m.source !== "form" && m.meal === slot);
  // Apple Health and Garmin send a day total, not meals: then one row says where the day came from.
  const hasMeals = formMeals.length > 0 || intake.meals.some((m) => (SLOTS as readonly string[]).includes(m.meal));
  const nutritionSource = intake.source && intake.source !== "mixed" ? ctx.sources.find((x) => x.provider === intake.source) : null;
  const anyConnected = ctx.sources.some((x) => x.status === "connected");

  return (
    <main className="page">
      <AppHeader />
      {isDemo && <DemoBanner />}
      <div className="screen-head row between" style={{ alignItems: "flex-end" }}>
        <h1 className="title">{t("logTitle")}</h1>
        {MANUAL_ENTRY && <button className="btn small" onClick={() => setAdding(true)}><IconPlus size={18} />{t("addFood")}</button>}
      </div>

      <section aria-labelledby="kcal">
        <div className="eyebrow" id="kcal">{t("calories")}</div>
        {targets ? (
          <>
            <div className="big" style={{ fontSize: 40, marginBlockStart: "var(--s2)" }}>
              {intake.kcal !== null ? Math.round(intake.kcal).toLocaleString("en-US") : "0"}
              <small>/ {targets.kcal.toLocaleString("en-US")} {t("kcal")}</small>
            </div>
            <div style={{ marginBlock: "var(--s3) var(--s2)" }}><Bar value={intake.kcal} max={targets.kcal} thick /></div>
            {([["protein", intake.proteinG, targets.proteinG, "g"], ["carbs", intake.carbsG, targets.carbsG, "g"], ["fat", intake.fatG, targets.fatG, "g"], ["water", intake.waterMl !== null ? intake.waterMl / 1000 : null, targets.waterMl / 1000, "L"]] as const).map(([k, got, tg, u]) => (
              <div className="macro-row" key={k}>
                <span>{t(k)}</span>
                <span className="v ltr">{got !== null ? (u === "L" ? got.toFixed(1) : Math.round(got)) : 0} <small>/ {u === "L" ? tg.toFixed(1) : tg} {u}</small></span>
                <Bar value={got} max={tg} />
              </div>
            ))}
            <p className="note" style={{ marginBlockStart: "var(--s2)" }}>
              {t("source")}: {srcName(intake.source)}{intake.otherSources.length ? ` · ${t("skippedCopies", { list: intake.otherSources.map((x) => t(`src_${x}`)).join(", ") })}` : ""}
            </p>
            {view.targetsStatus === "proposed" && (
              <div className="banner" style={{ marginBlockStart: "var(--s3)" }}>
                <span>{t("targetsProposed")}: <span className="ltr">{targets.baseKcal} {t("kcal")}</span></span>
                <ActionButton url="/targets/approve" label={t("approve")} className="btn small" />
              </div>
            )}
          </>
        ) : <p className="empty">{t("noTargets")}</p>}
      </section>

      <Section id="meals" title={t("meals")}>
        <div className="list">
          {!hasMeals && (
            intake.kcal !== null ? (
              <div className="li static">
                <span className="body">
                  <span className="t">{t("dayTotal")}</span>
                  <span className="s">{srcName(intake.source)}{nutritionSource?.lastSyncAt ? ` · ${relTime(nutritionSource.lastSyncAt, ctx.locale)}` : ""}</span>
                </span>
                <span className="end ltr">{Math.round(intake.kcal)} {t("kcal")}</span>
              </div>
            ) : (
              <Link href="/devices" className="li">
                <span className="ico"><IconLink /></span>
                <span className="body">
                  <span className="t">{t("nothingSyncedToday")}</span>
                  <span className="s">{anyConnected ? t("syncedFoodHint") : t("connectFoodHint")}</span>
                </span>
              </Link>
            )
          )}
          {hasMeals && SLOTS.map((slot) => {
            const mine = formBySlot(slot);
            const other = otherBySlot(slot);
            const kcal = mine.reduce((a, [, rows]) => a + rows.reduce((s, r) => s + Number(r.kcal), 0), 0) + other.reduce((a, m) => a + (m.kcal ?? 0), 0);
            return (
              <div key={slot} className="li static" style={{ alignItems: "flex-start" }}>
                <span className="body">
                  <span className="t">{t(`meal_${slot}`)}</span>
                  {mine.length === 0 && other.length === 0 && <span className="s">{t("notLogged")}</span>}
                  {mine.map(([id, rows]) => (
                    <span key={id} className="s row between" style={{ gap: "var(--s2)" }}>
                      <span>{rows.map((r) => `${r.name} ${Math.round(Number(r.grams))}${t("grams")}`).join(" · ")}{rows.some((r) => !r.verified) ? ` · ${t("estimated")}` : ""}</span>
                      {MANUAL_ENTRY && <DeleteMeal mealId={id} label={t("delete")} />}
                    </span>
                  ))}
                  {other.map((m, i) => <span key={i} className="s">{t(`src_${m.source}`)}</span>)}
                </span>
                <span className="end ltr">{kcal > 0 ? `${Math.round(kcal)} ${t("kcal")}` : ""}</span>
              </div>
            );
          })}
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t(`fuel_${ctx.nutrition.fueling.underfueling}`)}</p>
        {mfp?.status === "connected" && <p className="note">{t("myFitnessPal")}: {relTime(mfp.lastSyncAt, ctx.locale)}</p>}
      </Section>

      {MANUAL_ENTRY && <CheckIn />}
      {MANUAL_ENTRY && adding && <FoodLogger onClose={() => setAdding(false)} />}
    </main>
  );
}
