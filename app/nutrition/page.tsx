"use client";
import type { TodayView } from "@/lib/today";
import { translator } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import DemoBanner from "@/components/DemoBanner";
import ActionButton from "@/components/ActionButton";
import DeleteMeal from "@/components/DeleteMeal";
import Loading from "@/components/Loading";
import { relTime } from "@/components/ui";

interface FormMeal { meal_id: string; meal: string; name: string; grams: number | string; kcal: number | string; verified: boolean }

function Bar({ got, target, color }: { got: number | null; target: number; color: string }) {
  const pct = got === null ? 0 : Math.min(100, (got / Math.max(target, 1)) * 100);
  return <div className="bar" style={{ height: 6, marginBlockStart: 6 }}><span style={{ width: `${pct}%`, background: color }} /></div>;
}

export default function NutritionPage() {
  const { data, error, reload } = useApi<{ isDemo: boolean; view: TodayView; formMeals: FormMeal[] }>("/view/nutrition");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const s = { isDemo: data.isDemo };
  const view = data.view;
  const { ctx, targets, result } = view;
  const t = translator(ctx.locale);
  const intake = ctx.nutrition.intake;
  const formMeals = data.formMeals;
  const byMeal = new Map<string, typeof formMeals>();
  for (const m of formMeals) (byMeal.get(m.meal_id) ?? byMeal.set(m.meal_id, []).get(m.meal_id)!).push(m);
  const mfp = ctx.sources.find((x) => x.provider === "myfitnesspal");
  const plan = result.plan;
  const srcName = (src: string | null) => (src === "mixed" ? t("sourceMixed") : src ? t(`src_${src}`) : "—");

  return (
    <main className="page stack">
      {s.isDemo && <DemoBanner />}
      <header className="header"><div><h1>{t("nutritionTitle")}</h1><div className="date">{t("today")}</div></div></header>

      <section className="card">
        <div className="card-title"><h2>{t("formTargets")}</h2>{view.targetsStatus === "proposed" && <ActionButton url="/targets/approve" label={t("approve")} />}</div>
        {targets ? (
          <div className="stack">
            {([["calories", intake.kcal, targets.kcal, "kcal", "var(--ink)"], ["protein", intake.proteinG, targets.proteinG, "g", "var(--fuel)"], ["carbs", intake.carbsG, targets.carbsG, "g", "var(--pace)"], ["fat", intake.fatG, targets.fatG, "g", "var(--atlas)"], ["water", intake.waterMl, targets.waterMl, "ml", "var(--info)"]] as const).map(([k, got, tg, u, color]) => (
              <div key={k}>
                <div className="row between small"><span>{t(k)}</span><span className="num ltr">{got !== null ? Math.round(got) : "—"} / {tg} {u}</span></div>
                <Bar got={got} target={tg} color={color} />
              </div>
            ))}
            <p className="xs muted" style={{ margin: 0 }}>{t("source")}: {srcName(intake.source)}{intake.otherSources.length ? ` · ${t("skippedCopies", { list: intake.otherSources.map((x) => t(`src_${x}`)).join(", ") })}` : ""}</p>
            {view.targetsStatus === "proposed" && <p className="xs" style={{ margin: 0, color: "var(--warn)" }}>{t("targetsProposed")}: <span className="ltr">{targets.baseKcal} kcal</span></p>}
          </div>
        ) : <p className="small muted" style={{ margin: 0 }}>{t("noTargets")}</p>}
      </section>

      {ctx.nutrition.mfpGoals && Object.values(ctx.nutrition.mfpGoals).some(Boolean) && (
        <section className="card tight">
          <div className="label-s">{t("mfpGoals")}</div>
          <div className="small num" style={{ marginBlockStart: 6 }}>
            {ctx.nutrition.mfpGoals.kcal ?? "—"} kcal · P {ctx.nutrition.mfpGoals.proteinG ?? "—"} · C {ctx.nutrition.mfpGoals.carbsG ?? "—"} · F {ctx.nutrition.mfpGoals.fatG ?? "—"}
          </div>
        </section>
      )}

      {(plan.nutrition.preWorkout || plan.nutrition.postWorkout || plan.nutrition.nextMeals.length > 0) && (
        <section className="card">
          <div className="coach">
            <div className="avatar fuel">F</div>
            <div className="grow explain">
              <div className="xs muted" style={{ marginBlockEnd: 4 }}>{t("coach_fuel")}</div>
              {plan.nutrition.preWorkout && <p><b>{t("preWorkout")}: </b>{plan.nutrition.preWorkout}</p>}
              {plan.nutrition.postWorkout && <p><b>{t("postWorkout")}: </b>{plan.nutrition.postWorkout}</p>}
              <p className="muted">{plan.nutrition.note}</p>
            </div>
          </div>
          {plan.nutrition.nextMeals.length > 0 && (
            <div className="section-gap">
              <div className="label-s">{t("nextMeal")} · {t("estimated")}</div>
              {plan.nutrition.nextMeals.map((m, i) => (
                <div className="ex" key={i}><span>{m.name} <span className="xs muted">({m.when})</span></span><span className="num muted xs">~{m.kcal} kcal · P{m.proteinG} C{m.carbsG} F{m.fatG}</span></div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="card">
        <div className="card-title"><h2>{t("meals")}</h2></div>
        {intake.meals.length === 0 && formMeals.length === 0 && <p className="small muted" style={{ margin: 0 }}>{intake.kcal !== null ? <>{t("logInProgress")}: <span className="ltr">{Math.round(intake.kcal)} kcal</span> ({srcName(intake.source)})</> : t("noMeals")}</p>}
        {[...byMeal.entries()].map(([id, rows]) => (
          <div key={id} className="item-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t(`meal_${rows[0].meal}`)}</div>
              <div className="xs muted">{rows.map((r) => `${r.name} ${Math.round(Number(r.grams))}${t("grams")}`).join(" · ")}</div>
              {rows.some((r) => !r.verified) && <div className="xs" style={{ color: "var(--warn)" }}>{t("estimated")}</div>}
            </div>
            <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
              <span className="num small ltr">{Math.round(rows.reduce((a, r) => a + Number(r.kcal), 0))} kcal</span>
              <DeleteMeal mealId={id} label={t("delete")} />
            </div>
          </div>
        ))}
        {intake.meals.filter((m) => m.source !== "form").map((m, i) => (
          <div key={`x${i}`} className="item-row">
            <div><div style={{ fontWeight: 600 }}>{t(`meal_${m.meal}`)}</div><div className="xs muted">{t(`src_${m.source}`)}</div></div>
            <span className="num small ltr">{m.kcal !== null ? Math.round(m.kcal) : "—"} kcal</span>
          </div>
        ))}
      </section>

      <section className="card tight">
        <div className="label-s">{t("fuelingStatus")}</div>
        <p className="small" style={{ marginBlockEnd: 0 }}>{t(`fuel_${ctx.nutrition.fueling.underfueling}`)}</p>
      </section>

      <p className="xs muted" style={{ textAlign: "center" }}>{t("myFitnessPal")}: {mfp?.status === "connected" ? relTime(mfp.lastSyncAt, ctx.locale) : t("notConnected")}</p>
    </main>
  );
}
