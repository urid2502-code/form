# Architecture

```
iPhone (Safari / Home Screen web app)
  │  Static web app on GitHub Pages: Today · Train · Log · Progress · Coaches (+ Profile, Integrations)
  │  on-device: barcode decoding (zxing), label OCR (Tesseract heb+eng), speech recognition
  │  every view reads the API with a bearer token (lib/client.ts)
  ▼
Supabase Edge Function "api" (Deno; the only place that holds keys)
  ├─ lib/api/router.ts, routes.ts  every endpoint, CORS for the Pages origin
  ├─ /ingest/apple-health      ← iPhone (Health Auto Export / Shortcut), bearer token
  ├─ /cron/daily               ← Supabase Cron "form-sync" every 3 h (also pulled on app open if older than 3 h)
  ├─ lib/sync.ts               Health Data Intelligence: pull, raw store, normalise, dedupe
  ├─ lib/engine/*              deterministic numbers: baselines, load, readiness, zones, nutrition, planner
  ├─ lib/agents/*              specialists → Head Coach → Safety (bounded, cached, budgeted)
  └─ lib/food/*                food DB, providers, parsing, label reading, vision adapters
  ▼
Postgres: Supabase in production (own schema "form", own role), PGlite locally and in tests (same SQL and migrations)
```

## Deployment

The same setup as NomadPay. `.github/workflows/pages.yml` runs on every push to `main`: tests and typecheck, then `next build` exports the static site, which is published to GitHub Pages; it needs no secrets. The API is deployed from a developer machine with `npm run deploy:function` (`scripts/deploy-function.mjs`): `build:api` bundles it with esbuild (migrations embedded, `node:` built-ins, `npm:postgres`), then the Supabase Management API stores the settings from `.env.local` as function secrets and deploys the function with `verify_jwt` off. Sign-in is Google through Supabase Auth: the browser sends the Supabase access token, and the API accepts it only for `FORM_OWNER_EMAIL` with an OAuth session (`lib/auth-token.ts`).

## Principles

- **Numbers come from code.** Baselines, load, readiness, targets and food arithmetic are deterministic and unit-tested. Language models only choose and explain, and their output is schema-validated and safety-checked.
- **Every row has `user_id`.** The MVP has one athlete (`me`) and a separate `demo` account. Multi-user later means mapping more Supabase Auth users to accounts; the schema does not change.
- **Raw payloads are kept** (`raw_records`), so a mapping fix can be re-run over old data.
- **Nothing is silent.** A rules plan says it is a rules plan, demo data has a banner, estimated food is marked, and every sync is logged in `sync_runs`.

## Data flow for one morning

1. Cron pulls Garmin for the last 4 days (42 days on the first sync). Apple Health arrives whenever the phone sends it.
2. `resolveMetrics` keeps one value per metric per day by source priority (Garmin › Apple Health › MyFitnessPal export). Sources that disagree by more than 15% are reported, not averaged.
3. `baseline` computes each personal 28-day mean and spread (at least 7 readings). Deviations are z-scores.
4. `summariseLoad` computes session load as minutes × effort. Effort comes from heart-rate reserve if available, then logged RPE, then a sport default. From that come acute 7-day load, chronic 28-day load, ACWR, run-volume change and flags. Device loads are shown but never mixed in.
5. `assessReadiness` blends HRV, resting HR, sleep, load and how you feel, weighted and clamped. A score is shown only with physiology and a baseline, and always comes with a confidence level and a list of missing data.
6. `decideDay` takes the schedule, readiness, modifiers and concurrent-training rules, and produces the day type, run type, strength focus and time cap.
7. `computeTargets` sets a stable weekly base plus a capped adjustment for today's planned training, never for watch calories. Carbohydrate floors depend on the day type. A deficit is capped at 500 kcal and never goes below 1.2 × BMR.
8. The orchestrator runs specialists → Head Coach → Safety (see `AGENTS.md`), then caches the plan by a hash of its inputs.

## Deduplication

| Case | Rule |
|---|---|
| Same workout from Garmin and Apple Health | Matched when sport is compatible, start times are within 10 minutes, duration is within 20% and distance within 15%. The higher-priority copy is kept and the other gets `duplicate_of`. |
| MyFitnessPal food via CSV, Apple Health and Garmin | One source per day, never summed. Meal-level sources win over day totals. |
| FORM's own log plus MyFitnessPal export | Merged by meal slot. Each slot comes from one source, FORM first. |
| FORM's own log plus an Apple Health day total | Added together, because FORM never writes food to Apple Health. If the totals are within 15% of each other, they are treated as the same food logged twice and counted once. |
| Exercise calories | Ignored for intake and targets, so nothing is counted twice. |
| Re-imports and re-syncs | Upserts on natural keys, so they are idempotent. |

## Schema (migrations in `db/migrations`)

`users`, `profiles` (versioned), `sources`, `sync_runs`, `raw_records`, `daily_metrics`, `activities`, `nutrition_entries` (meal-level or day totals, with `meal_id`, `food_id`, `grams`, `method`), `nutrition_targets` (origin `form`, status proposed or approved), `checkins`, `plans`, `memory_items`, `foods`, `saved_meals`, `ai_usage`, `kv`, `audit_log`.

## Cost control

- Up to 5 model calls per plan, cached by inputs, with a per-day cap (`FORM_AI_DAILY_PLAN_CAP`).
- `ai_usage` records every call's tokens and estimated cost. A paid call only runs if the feature is switched on and the month's spend is under the limit.
- Food: barcode decoding and label OCR run on the phone for free. Open Food Facts results are cached per product. The text parser is rules-based and free, and AI parsing is optional.
