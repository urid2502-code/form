# FORM — personal coaching team

FORM is a mobile-first web app (installable on iPhone from Safari) that reads your Garmin, Apple Health and MyFitnessPal data, works out your readiness and training load, and gives you one coordinated plan for today, from a team of AI coaches checked by a safety layer. It also logs food by photo, barcode, label, voice or text.

**This is phase 1:** Today screen, data sources, coaching agents, nutrition and food logging. The research department (phase 2), The Grill onboarding, the workout player, weekly board and progress charts are not built yet. See `docs/FEATURES.md`.

## Run it on your computer (Windows, macOS or Linux)

Needs Node.js 20 or newer. FORM has two parts: the API and the web app. Run each in its own terminal:

```bash
npm install
npm run api      # API on http://localhost:8787 (data in .data/pglite)
npm run dev      # web app on http://localhost:3000
```

Open http://localhost:3000. Locally, with no `APP_PASSWORD`, there is no login. Go to **Profile → Demo mode** to see the whole app with synthetic data, or fill in your profile and connect your sources.

Data is stored in `.data/pglite` (a real Postgres database running in WASM), so no database setup is needed to try it. Server settings for `npm run api` go in `.env.local` (see `.env.example`).

```bash
npm test          # 48 unit, integration and API tests
npm run typecheck
npm run build     # static web app in out/
npm run build:api # API bundle for the Supabase Edge Function
```

## How it is hosted

- **Web app:** GitHub Pages, https://urid2502-code.github.io/form/ (static files, no secrets).
- **API:** one Supabase Edge Function, https://<project-ref>.supabase.co/functions/v1/api. It holds every key and talks to the database.
- **Database:** Supabase Postgres, in its own schema `form` with its own role `form_app`.
- **Morning job:** the "Daily coaching job" GitHub Actions workflow calls `/cron/daily` at 03:30 UTC (05:30 in Israel in winter). It syncs Garmin and prepares the plan. GitHub pauses scheduled workflows after 60 days without commits; re-enable it in the Actions tab if that happens.

Every push to `main` runs `.github/workflows/deploy.yml`: tests, then the API to Supabase and the web app to GitHub Pages.

## Deploy, then use it on your iPhone

### 1. Supabase database

FORM can share a Supabase project with another app: it gets its own schema and its own database role, so it never touches the other app's tables and the schema is not exposed through Supabase's REST API. In the project's **SQL Editor**, with a strong password of your own:

```sql
create role form_app with login password 'CHANGE_ME';
grant form_app to postgres;
create schema if not exists form authorization form_app;
alter role form_app set search_path = form;
```

Tables are created in `form` on the first request. With `DATABASE_SCHEMA=form`, FORM refuses to start if the connection lands in any other schema. On a project of its own, skip this and use the normal `postgres` pooler string without `DATABASE_SCHEMA`.

### 2. GitHub secrets

In the repository, open **Settings → Secrets and variables → Actions** and add these repository secrets:

| Secret | Value |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | A Supabase personal access token (supabase.com → Account → Access Tokens), used only to deploy the API |
| `DATABASE_URL` | `postgresql://form_app.<project-ref>:<password>@<pooler-host>:6543/postgres` (Supabase **Connect → Transaction pooler**, with the user `postgres` replaced by `form_app`) |
| `APP_PASSWORD` | Your login password |
| `SESSION_SECRET` | 32+ random characters |
| `CRON_SECRET` | Random characters; enables the morning job |
| Optional | `INGEST_TOKEN`, `GARMIN_PERSONAL_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `USDA_FDC_API_KEY` |

Optional repository variables: `SUPABASE_PROJECT_REF` (default `kxwuwnygyhadbmebmkza`), `DATABASE_SCHEMA` (default `form`), `FORM_VISION_PROVIDER`.

### 3. GitHub Pages

**Settings → Pages → Build and deployment → Source: GitHub Actions.** Then run the **Deploy** workflow (Actions tab), or push to `main`. After changing a secret, run Deploy again.

### 4. iPhone

Open https://urid2502-code.github.io/form/ in Safari, tap **Share → Add to Home Screen**, and log in with `APP_PASSWORD`.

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
