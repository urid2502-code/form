# Handoff: where FORM stands (17 Dec 2026)

Read this first, then `CLAUDE.md` (rules), `docs/ROADMAP.md` (status per feature) and `docs/KNOWN_LIMITATIONS.md`.

## What the owner asked for (latest)
1. **Design** per the master prompt and the design brief (dark, minimal, five tabs, matching the reference mockups).
2. **Google sign-in** as the only login (done; owner = urid2502@gmail.com).
3. **All data pulled automatically** from Garmin, Apple Health and MyFitnessPal, kept up to date. **No manual entry for now**: no adding food, check-ins or workouts by hand.
4. Keep the Supabase and Google setup as it is.

## Live
- **Web app:** https://urid2502-code.github.io/form/ (GitHub Pages). Every push to `main` runs `.github/workflows/pages.yml` (tests → build → deploy; no secrets).
- **API:** Supabase Edge Function `api` (v8), project `uri-q` (`kxwuwnygyhadbmebmkza`): https://kxwuwnygyhadbmebmkza.supabase.co/functions/v1/api
- **Database:** same project, schema `form`, role `form_app`. Migrations 001–004 run automatically on the first request.
- **Scheduled sync:** Supabase Cron job `form-sync` (`15 */3 * * *`) → `GET /cron/daily` with the bearer from Vault secret `form_cron_secret`. Verified: returns 200 (`garmin: not_configured` until Garmin is connected).
- **Deploy the API:** `$env:SUPABASE_ACCESS_TOKEN='sbp_…'; npm run deploy:function` (reads `.env.local`, which is not in git: on a new computer, recreate it from `.env.example` and the values the owner keeps).

## Done in this session
- **Design system and all R1 screens:** Today, Train (week/history/library), session detail, **activity detail with post-workout analysis** (vs similar runs, Garmin fields as reported, HR zones), Log, Progress (+ goals, **records**), Coaches (+ **weekly review**, chat, research placeholder), The Grill, notifications, profile, integrations. Hebrew RTL default + English, dark + light.
- **Connections in the app** (`app/devices/page.tsx`, `lib/connections.ts`, routes `/connect/garmin`, `/connect/apple-health`):
  - Garmin: paste the Personal API key → checked with Garmin → stored AES-GCM encrypted (`FORM_ENCRYPTION_KEY`) → first sync imports 6 weeks.
  - Apple Health: "Create connection" shows URL + token once (stored as a hash) for the Health Auto Export app.
  - MyFitnessPal: no API exists; arrives through Apple Health and Garmin Connect, deduplicated per day.
- **Manual entry off:** `lib/features.ts` `MANUAL_ENTRY = false` hides the food logger, check-in, workout player and file uploads. Code and API routes remain.
- **Visual QA:** 78 real screenshots (`design/screenshots`), reference comparisons (`design/comparisons`), report `docs/DESIGN_QA_REPORT.md`. Re-run: `npm run api`, build with base path, `node scripts/serve-static.mjs`, `npm run qa:screens`, `python scripts/compare-refs.py`.
- **Docs:** DESIGN_SYSTEM, ROADMAP, DECISIONS, KNOWN_LIMITATIONS, SECURITY, TESTING, DATA_SOURCES, RESEARCH_PIPELINE, DESIGN_TOOLKIT, DESIGN_QA_REPORT. Project skills in `.claude/skills/` and dev agents in `.claude/agents/`.
- 60 tests pass; typecheck and both builds pass.

## Waiting for the owner (can't be done without him)
1. **Connect Garmin:** create a key at connect.garmin.com → Settings → Personal API (on a computer), paste it in FORM → Profile → Integrations → Garmin.
2. **Connect Apple Health:** in Integrations → Apple Health → Create connection; on the iPhone install Health Auto Export, add a REST automation with the URL and header shown (hourly). REST automations may need that app's paid tier.
3. **MyFitnessPal:** in MyFitnessPal → Sync Apps & Devices, connect Apple Health (allow Nutrition) and/or Garmin Connect.
4. **Revoke the Supabase access token** that was pasted in chat (supabase.com/dashboard/account/tokens) and make a new one for deploys.
5. **Delete the 5 unused GitHub repo secrets** (Settings → Secrets and variables → Actions). Nothing uses them.
6. Decide on an **AI key** (`ANTHROPIC_API_KEY`, paid) for coach chat, AI plans and the research pipeline. Add it to `.env.local` and redeploy.

## Next steps for the next Claude (in order)
1. After the owner connects Garmin: check Integrations → sync history, then `/view/train` and an activity screen with real data. Fix any field mapping in `lib/integrations/garmin/mapper.ts` (raw payloads are in `raw_records`, so re-running the mapping is enough).
2. Same for the first Apple Health upload (`lib/integrations/applehealth.ts`).
3. Morning brief: a second cron job + `/cron/brief` route producing a short deterministic summary; web push later.
4. Research pipeline per `docs/RESEARCH_PIPELINE.md` (needs the AI key and a budget).
5. Design items still open in `docs/DESIGN_QA_REPORT.md` (Profile as a pure list, chat bubbles once the AI key exists, a real iPhone pass).

## Run locally
```powershell
git clone https://github.com/urid2502-code/form.git; cd form
npm install
npm run api   # http://localhost:8787, no login, data in .data/pglite
npm run dev   # http://localhost:3000 (Profile → Demo mode for synthetic data)
npm test; npm run typecheck; npm run build; npm run build:api
```
