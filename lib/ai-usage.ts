import "server-only";
import type { Db } from "@/lib/db";
import type { Usage } from "@/lib/agents/provider";

/**
 * AI usage tracking, monthly spend limit and opt-in switches for paid features.
 * Prices are estimates in USD per million tokens, overridable with FORM_PRICE_<MODEL>="in,out".
 */
const DEFAULT_PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [1, 5],
  "claude-sonnet-5-5": [3, 15],
  "claude-opus-5-5": [5, 25],
  "gpt-5-mini": [0.25, 2],
  "gemini-2.5-flash": [0.3, 2.5],
};

export function priceFor(model: string): [number, number] {
  const env = process.env[`FORM_PRICE_${model.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`];
  if (env) {
    const [i, o] = env.split(",").map(Number);
    if (Number.isFinite(i) && Number.isFinite(o)) return [i, o];
  }
  return DEFAULT_PRICES[model] ?? [3, 15];
}

export function estimateCost(u: Usage): number {
  const [pi, po] = priceFor(u.model);
  return (u.inputTokens * pi + u.outputTokens * po) / 1_000_000;
}

export type AiFeature = "coaching" | "meal_photo" | "label" | "text_parse";

export interface AiSettings {
  coaching: boolean; // daily plan by the AI coaches (needs ANTHROPIC_API_KEY)
  mealPhoto: boolean; // paid: photo recognition
  labelAi: boolean; // paid: AI reading of labels when on-device OCR fails
  textParse: boolean; // paid: AI parsing of typed/spoken meals (free rules parser otherwise)
  monthlyLimitUsd: number;
}

export const DEFAULT_AI_SETTINGS: AiSettings = { coaching: true, mealPhoto: false, labelAi: false, textParse: false, monthlyLimitUsd: 5 };

export async function getAiSettings(db: Db, userId: string): Promise<AiSettings> {
  const r = await db.query<{ value: Partial<AiSettings> }>("select value from kv where user_id = $1 and key = 'ai_settings'", [userId]);
  return { ...DEFAULT_AI_SETTINGS, ...(r[0]?.value ?? {}) };
}

export async function saveAiSettings(db: Db, userId: string, s: AiSettings) {
  await db.query(
    "insert into kv (user_id, key, value) values ($1, 'ai_settings', $2::text::jsonb) on conflict (user_id, key) do update set value = excluded.value",
    [userId, JSON.stringify(s)],
  );
}

export async function monthSpend(db: Db, userId: string): Promise<number> {
  const r = await db.query<{ s: number | null }>(
    "select coalesce(sum(est_cost_usd), 0)::float8 as s from ai_usage where user_id = $1 and at >= date_trunc('month', now())",
    [userId],
  );
  return Number(r[0]?.s ?? 0);
}

export async function recordUsage(db: Db, userId: string, feature: AiFeature, u: Usage) {
  await db.query(
    "insert into ai_usage (user_id, feature, provider, model, input_tokens, output_tokens, est_cost_usd) values ($1,$2,$3,$4,$5,$6,$7)",
    [userId, feature, u.provider, u.model, u.inputTokens, u.outputTokens, estimateCost(u)],
  );
}

export type Gate = { allowed: true } | { allowed: false; reason: "not_configured" | "disabled" | "budget" };

/** A paid AI call goes ahead only if configured, switched on by the athlete, and under the monthly limit. */
export async function canUse(db: Db, userId: string, feature: AiFeature, configured: boolean): Promise<Gate> {
  if (!configured) return { allowed: false, reason: "not_configured" };
  const s = await getAiSettings(db, userId);
  const on = feature === "coaching" ? s.coaching : feature === "meal_photo" ? s.mealPhoto : feature === "label" ? s.labelAi : s.textParse;
  if (!on) return { allowed: false, reason: "disabled" };
  if ((await monthSpend(db, userId)) >= s.monthlyLimitUsd) return { allowed: false, reason: "budget" };
  return { allowed: true };
}
