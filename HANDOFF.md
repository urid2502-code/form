# Handoff: where FORM stands (17 Dec 2026)

## Live
- **Web app:** https://urid2502-code.github.io/form/ (GitHub Pages, static). Every push to `main` runs `.github/workflows/pages.yml` (no secrets).
- **API:** Supabase Edge Function `api` in project `uri-q` (`kxwuwnygyhadbmebmkza`, Frankfurt): https://kxwuwnygyhadbmebmkza.supabase.co/functions/v1/api
- **Database:** the same Supabase project, schema `form`, role `form_app` (search_path `form`). The project's other tables are untouched. Tables are created on the first API request.
- **Sign-in:** Google through Supabase Auth; only `FORM_OWNER_EMAIL` (urid2502@gmail.com) gets in.
- **API deploy:** from your computer, like NomadPay: `$env:SUPABASE_ACCESS_TOKEN = 'sbp_…'; npm run deploy:function` (settings in `.env.local`, never committed). Nothing is stored on GitHub.
- **Garmin:** pulled when the app opens, at most every 6 hours.
- **Vercel and Neon are no longer used.** The old Vercel project (`form-virid-pi.vercel.app`) and its Neon database can be deleted from the Vercel dashboard.

## Run locally (Windows, VS Code)
```powershell
git clone https://github.com/urid2502-code/form.git
cd form
npm install
npm run api        # API on http://localhost:8787, no login locally, data in .data/pglite
npm run dev        # web app on http://localhost:3000
npm test
```

## Read first
`CLAUDE.md` (conventions and rules), `docs/ARCHITECTURE.md`, `docs/AGENTS.md`, `docs/INTEGRATIONS.md`, `docs/FEATURES.md`.

## Original specs
`docs/specs/01–04`: core app, MyFitnessPal and nutrition, food intelligence, research department.

## Next phases (in order)
1. **Research department** (`docs/specs/04`): a daily job pulling from PubMed E-utilities, Europe PMC, OpenAlex and Crossref (free, no keys); dedupe by DOI; cheap-model screening and stronger-model evaluation; evidence grades; versioned `knowledge_items` table with retrieval for the coaches; a FORM Research feed; program changes need user approval; individual response tracking. External text is untrusted data.
2. **The Grill** onboarding (adaptive interview that writes to `profiles` and `memory_items`, with provenance) and an editable memory view.
3. **Workout player** (sets, rest timer, RPE/RIR logging, PRs, writes `activities` with source `form`), plus a "Start workout" button on Today.
4. Coach chat screens, the weekly coaching board, progress charts, web push notifications.
5. Running the food-recognition benchmark on real photos with known weights (`npm run benchmark:food`).
