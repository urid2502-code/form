# Data sources and provenance

Every value FORM shows is one of: **imported** (from a provider, as reported), **calculated** (deterministic code on imported values, in `lib/engine`), or **unavailable**. Nothing is estimated in place of a missing measurement.

| Data | Primary | Fallback | Dedup |
|---|---|---|---|
| Activities | Garmin | Apple Health workouts | `lib/engine/dedup.ts` (same start ±10 min, similar duration) |
| HRV, resting HR, sleep, VO2 max, weight, steps | Garmin | Apple Health | per metric/day, priority in `dedup.ts` |
| Nutrition (kcal, macros, water) | MyFitnessPal via Apple Health | via Garmin food log | `dailyIntake` in `lib/engine/nutrition.ts`: one source per day |
| Training effect, load, dynamics, HR zones | Garmin activity payload (`raw_records`) | — | shown as reported |
| Readiness | FORM calculation from your 28-day baselines | — | labelled "FORM estimate, not a Garmin score" |
| Run comparison, records, weekly review | FORM calculation (`lib/engine/analysis.ts`) | — | labelled |

Provenance is stored per row (`source` column) and raw payloads in `raw_records`. The Integrations screen shows each source's last successful sync, and errors.

Food databases (only used when manual entry is on): Open Food Facts, USDA FoodData Central, built-in reference foods. See `INTEGRATIONS.md`.
