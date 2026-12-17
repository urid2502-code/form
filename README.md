# FORM ג€” personal coaching team

FORM is a mobile-first web app (installable on iPhone from Safari) that reads your Garmin, Apple Health and MyFitnessPal data, works out your readiness and training load, and gives you one coordinated plan for today, from a team of AI coaches checked by a safety layer. It also logs food by photo, barcode, label, voice or text.

**This is phase 1:** Today screen, data sources, coaching agents, nutrition and food logging. The research department (phase 2), The Grill onboarding, the workout player, weekly board and progress charts are not built yet. See `docs/FEATURES.md`.

## Run it on your computer (Windows, macOS or Linux)

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Locally, with no `APP_PASSWORD`, there is no login. Go to **Profile ג†’ Demo mode** to see the whole app with synthetic data, or fill in your profile and connect your sources.

Data is stored in `.data/pglite` (a real Postgres database running in WASM), so no database setup is needed to try it.

```bash
npm test          # 43 unit and integration tests
npm run typecheck
npm run build
```

## Deploy (Vercel + Neon), then use it on your iPhone

1. On vercel.com, choose **Add New ג†’ Project**, then import `urid2502-code/form`. Keep the defaults (Next.js). The region is set to Frankfurt in `vercel.json`.
2. Before the first deploy, add the environment variables `APP_PASSWORD`, `SESSION_SECRET`, `INGEST_TOKEN` and `CRON_SECRET` (see `.env.example`). Click **Deploy**.
3. In the project, open **Storage ג†’ Create Database ג†’ Neon (Postgres)**, choose region Frankfurt, and connect it to the project. This sets `DATABASE_URL` automatically.
4. **Redeploy**, so the app picks up `DATABASE_URL`. Tables are created automatically on the first request, with row-level security on.
5. Optional: add `GARMIN_PERSONAL_API_KEY` and `ANTHROPIC_API_KEY`, then redeploy.
6. On the iPhone, open the site in Safari, tap **Share ג†’ Add to Home Screen**, and log in with `APP_PASSWORD`.

`vercel.json` runs `/api/cron/daily` every day at 03:30 UTC, which is 05:30 in Israel in winter. It syncs Garmin and prepares the plan.

### Supabase

On its own Supabase project, put the **Transaction pooler** connection string in `DATABASE_URL` and you are done.

To share an existing Supabase project with another app, FORM gets its own schema and its own database role, so it never touches the other app's tables and the schema is not exposed through Supabase's REST API. In the project's **SQL Editor**, with a strong password of your own:

```sql
create role form_app with login password 'CHANGE_ME';
grant form_app to postgres;
create schema if not exists form authorization form_app;
alter role form_app set search_path = form;
```

Then in Vercel set:
- `DATABASE_URL` = `postgresql://form_app.<project-ref>:<password>@<pooler-host>:6543/postgres` (copy the Transaction pooler string from **Connect** and replace the user `postgres` with `form_app`)
- `DATABASE_SCHEMA` = `form`

If Vercel Storage (Neon) is connected, disconnect it first, because it overwrites `DATABASE_URL`. Redeploy. Tables are created in `form` on the first request. With `DATABASE_SCHEMA` set, FORM refuses to start if the connection lands in any other schema.

## Connect your data

| Source | How | Setup |
|---|---|---|
| Garmin | Official **Personal API**, read-only, your own data | Create a key at connect.garmin.com ג†’ Settings ג†’ Personal API, then set `GARMIN_PERSONAL_API_KEY`. The first sync pulls 42 days to build baselines. |
| Apple Health | Your iPhone pushes data to FORM, because Apple Health has no cloud API | Set `INGEST_TOKEN`, then follow `docs/APPLE_HEALTH.md` (Health Auto Export app or an iOS Shortcut). |
| MyFitnessPal | Its API is closed to new developers. FORM uses MFP ג†’ Apple Health sync, plus the Premium CSV export | Turn on MFP's Apple Health sharing. Optionally upload the export CSVs in **Devices**. |
| FIT files | Manual fallback | Upload in **Devices**. |

Duplicates are handled automatically. A run that arrives from both Garmin and Apple Health counts once. MyFitnessPal food that arrives three ways (CSV, Apple Health, Garmin) counts once. A meal logged in FORM and again in MyFitnessPal also counts once. See `docs/ARCHITECTURE.md`.

## AI and costs

Without an AI key, FORM uses its deterministic rules engine and labels the plan as rules-based. With `ANTHROPIC_API_KEY`, each daily plan costs 5 model calls: 4 specialists and the Head Coach. Plans are cached by their inputs, so the same inputs never trigger new calls. Usage is tracked per call against a monthly limit you set in **Profile ג†’ AI & costs**. Paid food features (photo recognition, AI label reading, AI text parsing) stay off until you turn them on.

## Documentation

- `docs/ARCHITECTURE.md`: system, data flow, schema, deduplication, sync
- `docs/AGENTS.md`: the agents, their contracts and the safety layer
- `docs/INTEGRATIONS.md`: what each external source can and cannot provide, and what needs approval
- `docs/APPLE_HEALTH.md`: setting up the iPhone side
- `docs/PRIVACY.md`: privacy and security model
- `docs/FEATURES.md`: implemented features, remaining work, limitations
- `CLAUDE.md`: conventions for further development
