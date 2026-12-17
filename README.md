# FORM — personal coaching team

FORM is a mobile-first web app (installable on iPhone from Safari) that reads your Garmin, Apple Health and MyFitnessPal data, works out your readiness and training load, and gives you one coordinated plan for today, from a team of AI coaches checked by a safety layer. It also logs food by photo, barcode, label, voice or text.

**This is phase 1:** Today screen, data sources, coaching agents, nutrition and food logging. The research department (phase 2), The Grill onboarding, the workout player, weekly board and progress charts are not built yet. See `docs/FEATURES.md`.

## Run it on your computer (Windows, macOS or Linux)

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Locally, with no `APP_PASSWORD`, there is no login. Go to **Profile → Demo mode** to see the whole app with synthetic data, or fill in your profile and connect your sources.

Data is stored in `.data/pglite` (a real Postgres database running in WASM), so no database setup is needed to try it.

```bash
npm test          # 42 unit and integration tests
npm run typecheck
npm run build
```

## Deploy (Vercel + Supabase), then use it on your iPhone

1. Create a Supabase project. Copy the **Transaction pooler** connection string into `DATABASE_URL`.
2. Run `npm run migrate` with `DATABASE_URL` set (or let the app migrate on first start). Row-level security is enabled on every table with no policies, so Supabase's public API can read nothing. Only FORM's server reaches the data.
3. Import the repo into Vercel and set the variables from `.env.example`. At minimum set `APP_PASSWORD`, `SESSION_SECRET` and `DATABASE_URL`.
4. `vercel.json` schedules `/api/cron/daily` at 03:30 UTC, which is 05:30 in Israel in winter. It syncs Garmin and prepares the plan.
5. On the iPhone, open the site in Safari, then tap **Share → Add to Home Screen**. It runs full screen like an app.

## Connect your data

| Source | How | Setup |
|---|---|---|
| Garmin | Official **Personal API**, read-only, your own data | Create a key at connect.garmin.com → Settings → Personal API, then set `GARMIN_PERSONAL_API_KEY`. The first sync pulls 42 days to build baselines. |
| Apple Health | Your iPhone pushes data to FORM, because Apple Health has no cloud API | Set `INGEST_TOKEN`, then follow `docs/APPLE_HEALTH.md` (Health Auto Export app or an iOS Shortcut). |
| MyFitnessPal | Its API is closed to new developers. FORM uses MFP → Apple Health sync, plus the Premium CSV export | Turn on MFP's Apple Health sharing. Optionally upload the export CSVs in **Devices**. |
| FIT files | Manual fallback | Upload in **Devices**. |

Duplicates are handled automatically. A run that arrives from both Garmin and Apple Health counts once. MyFitnessPal food that arrives three ways (CSV, Apple Health, Garmin) counts once. A meal logged in FORM and again in MyFitnessPal also counts once. See `docs/ARCHITECTURE.md`.

## AI and costs

Without an AI key, FORM uses its deterministic rules engine and labels the plan as rules-based. With `ANTHROPIC_API_KEY`, each daily plan costs 5 model calls: 4 specialists and the Head Coach. Plans are cached by their inputs, so the same inputs never trigger new calls. Usage is tracked per call against a monthly limit you set in **Profile → AI & costs**. Paid food features (photo recognition, AI label reading, AI text parsing) stay off until you turn them on.

## Documentation

- `docs/ARCHITECTURE.md`: system, data flow, schema, deduplication, sync
- `docs/AGENTS.md`: the agents, their contracts and the safety layer
- `docs/INTEGRATIONS.md`: what each external source can and cannot provide, and what needs approval
- `docs/APPLE_HEALTH.md`: setting up the iPhone side
- `docs/PRIVACY.md`: privacy and security model
- `docs/FEATURES.md`: implemented features, remaining work, limitations
- `CLAUDE.md`: conventions for further development
