"use client";
import { translator, type Locale } from "@/lib/i18n";
import type { Session as PlanSession } from "@/lib/engine/plan-types";
import { IconLift, IconRun, IconStretch } from "./icons";

export function greeting(locale: Locale) {
  const t = translator(locale);
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date()));
  return h < 12 ? t("greetingMorning") : h < 18 ? t("greetingAfternoon") : t("greetingEvening");
}

export function sessionIcon(s: { kind: PlanSession["kind"] }) {
  return s.kind === "run" ? <IconRun /> : s.kind === "strength" ? <IconLift /> : <IconStretch />;
}

export function sessionMeta(s: PlanSession, t: ReturnType<typeof translator>) {
  if (s.kind === "run") return `${s.durationMin} ${t("minutes")} · ${t("zone", { z: s.target.zone.slice(1) })}`;
  if (s.kind === "strength") return `${s.durationMin} ${t("minutes")} · ${t("exercisesN", { n: s.exercises.length })}`;
  return `${s.durationMin} ${t("minutes")}`;
}
