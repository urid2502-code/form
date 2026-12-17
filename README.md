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

Open http://localhost:3000. Locally there is no sign-in (the API runs without `FORM_OWNER_EMAIL`). Go to **Profile → Demo mode** to see the whole app with synthetic data, or fill in your profile and connect your sources.

Data is stored in `.data/pglite` (a real Postgres database running in WASM), so no database setup is needed to try it. `npm run api` takes its settings from the shell environment (see `.env.example`); `.env.local` holds the production settings for the deploy.

```bash
npm test          # unit, integration and API tests
npm run typecheck
npm run build     # static web app in out/
npm run build:api # API bundle for the Supabase Edge Function
```

## How it is hosted (same setup as NomadPay)

- **Web app:** GitHub Pages, https://urid2502-code.github.io/form/ (static files, no secrets). Pushing to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml): tests, static build, deployment to Pages. The workflow needs no secrets: the Supabase URL and publishable key in it are public by design.
- **API:** one Supabase Edge Function, `api`, deployed from your computer with `npm run deploy:function`. It holds every server setting and talks to the database.
- **Sign-in:** Google through Supabase Auth. Only `FORM_OWNER_EMAIL`, signed in with Google, gets in.
- **Database:** Supabase Postgres, in its own schema `form` with its own role `form_app`.
- **Garmin:** pulled when you open the app, at most every 6 hours. `/cron/daily` (with `CRON_SECRET`) is there if you ever want an external scheduler.

## Deploy, then use it on your iPhone

### 1. Supabase database

FORM can share a Supabase project with another app: it gets its own schema and its own database role, so it never touches the other app's tables and the schema is not exposed through Supabase's REST API. In the project's **SQL Editor**, with a strong password of your own:

```sql
create role form_app with login password 'CHANGE_ME';
grant form_app to postgres;
create schema if not exists form authorization form_app;
alter role form_app set search_path = form;
```

Tables are created in `form` on the first request. With `DATABASE_SCHEMA=form`, FORM refuses to start if the connection lands in any other schema.

### 2. Google sign-in

The Supabase project needs the Google provider (**Authentication → Providers → Google**; uri-q already has it, from uri-kamuti). Under **Authentication → URL configuration**, add the redirect URLs `https://urid2502-code.github.io/form/**` and `http://localhost:3000/**`.

### 3. API (Supabase Edge Function)

Fill `.env.local` (see [`.env.example`](.env.example)): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL` (Supabase **Connect → Transaction pooler**, with the user `postgres` replaced by `form_app`), `DATABASE_SCHEMA=form`, `FORM_OWNER_EMAIL`, plus any optional keys. Create a personal access token at supabase.com/dashboard/account/tokens and run:

```powershell
$env:SUPABASE_ACCESS_TOKEN = 'sbp_…'; npm run deploy:function
```

This bundles the API, stores the settings as function secrets, deploys it with JWT verification off (it checks Google sessions itself) and confirms it answers. Run it again after changing the API or a setting. The npm script runs Node with `--use-system-ca`, so it also works on networks that inspect HTTPS with a company certificate.

### 4. Web app (GitHub Pages)

One-time setup: repo **Settings → Pages → Source: GitHub Actions**. Then every push to `main` publishes the site.

### 5. iPhone

Open https://urid2502-code.github.io/form/ in Safari, tap **Share → Add to Home Screen**, and continue with Google.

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
