# Handoff: where FORM stands (17 Dec 2026)

## Live
- **App:** https://form-virid-pi.vercel.app (Vercel project `urid2502-code/form`, region fra1). Every push to `main` deploys automatically.
- **Database:** Neon `form-db` (Frankfurt, free plan), connected through Vercel Storage. `DATABASE_URL` is set automatically. Tables are created on the first request.
- **Environment variables set:** `APP_PASSWORD` (Production) and the Neon variables. Since the password was posted in chat, change `APP_PASSWORD` and redeploy.
- **Not set yet (optional):** `GARMIN_PERSONAL_API_KEY`, `ANTHROPIC_API_KEY`, `INGEST_TOKEN` (Apple Health), `CRON_SECRET` (daily job), `USDA_FDC_API_KEY`, `SESSION_SECRET` (falls back to a key derived from `DATABASE_URL`). After adding any of them, redeploy.
- **Not verified live:** the first login, and the database through the app. Log in once and check that the Today screen loads.

## Run locally (Windows, VS Code)
```powershell
git clone https://github.com/urid2502-code/form.git
cd form
npm install
npm run dev        # http://localhost:3000, no login locally, data in .data/pglite
npm test           # 43 tests
```
To work against the live database, copy `DATABASE_URL` from Vercel (Settings ג†’ Environment Variables) into `.env.local`. This file is git-ignored.

## Read first
`CLAUDE.md` (conventions and rules), `docs/ARCHITECTURE.md`, `docs/AGENTS.md`, `docs/INTEGRATIONS.md`, `docs/FEATURES.md`.

## Original specs
`docs/specs/01ג€“04`: core app, MyFitnessPal and nutrition, food intelligence, research department.

## Next phases (in order)
1. **Research department** (`docs/specs/04`): a daily job pulling from PubMed E-utilities, Europe PMC, OpenAlex and Crossref (free, no keys); dedupe by DOI; cheap-model screening and stronger-model evaluation; evidence grades; versioned `knowledge_items` table with retrieval for the coaches; a FORM Research feed; program changes need user approval; individual response tracking. External text is untrusted data.
2. **The Grill** onboarding (adaptive interview that writes to `profiles` and `memory_items`, with provenance) and an editable memory view.
3. **Workout player** (sets, rest timer, RPE/RIR logging, PRs, writes `activities` with source `form`), plus a "Start workout" button on Today.
4. Coach chat screens, the weekly coaching board, progress charts, web push notifications.
5. Running the food-recognition benchmark on real photos with known weights (`npm run benchmark:food`).
