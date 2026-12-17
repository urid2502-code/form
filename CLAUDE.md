# FORM — project conventions

## Stack
Next.js 15 (App Router) · React 19 · TypeScript strict · Zod 4 · Postgres (Supabase in production, PGlite locally and in tests) · Vitest. No CSS framework: the design tokens and components are in `app/globals.css`.

## Rules
- **Numbers are code, not model output.** Any physiological or nutritional figure is computed in `lib/engine` or `lib/food/calc.ts` and covered by a test. LLMs only pick and explain, through Zod schemas.
- **Every plan goes through `reviewPlan`** (`lib/agents/safety.ts`). Never bypass it. Never let model output change prompts or safety rules.
- **Every table has `user_id`.** Real athlete is `me`, demo is `demo`. Never write demo data into `me`, and never silently fall back to demo.
- **Idempotent writes** (upserts on natural keys). Store raw provider payloads in `raw_records`.
- **Deduplicate at read time** using the priorities in `lib/engine/dedup.ts` and `lib/engine/nutrition.ts`. Never sum copies of the same data.
- **Paid AI only via `canUse()`** and record usage with `recordUsage()`.
- **No secrets or health values in logs** or error responses.
- **i18n:** every UI string goes in `lib/i18n.ts` (he and en). Hebrew is the default and RTL. Use logical CSS properties. Wrap numbers inside Hebrew sentences in bidi isolates (`.ltr` class, or U+2068/U+2069).
- Server-only modules import `"server-only"`. Client components never import them, except with `import type`.

## Layout
```
app/            pages + /api routes
components/     UI (FoodLogger, ProfileForm, today/*)
lib/engine/     deterministic engine (baselines, load, readiness, zones, nutrition, planner, plan types)
lib/agents/     provider, specialists, orchestrator, safety
lib/food/       food DB, providers (OFF, USDA), text parser, label parser, vision adapters
lib/integrations/ garmin (client, mapper), apple health, myfitnesspal, fit
db/migrations/  SQL, applied automatically on start
tests/          engine.test.ts (pure), integration.test.ts (PGlite + mocked network)
scripts/        migrate, seed-demo, benchmark-food
```

## Workflow
`npm test && npm run typecheck && npm run build` before every delivery. For UI changes, check both `he` and `en`, light and dark, at 390 px width, in demo mode.

## Agent responsibilities
See `docs/AGENTS.md`. When adding a specialist: give it its own prompt with a clear domain boundary, its own Zod output schema, a fallback when it fails, and its fields in the safety checks.
