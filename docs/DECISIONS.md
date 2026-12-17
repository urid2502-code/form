# Decisions

Newest first. Each entry: decision, reason, consequence.

### 2026-12-17 Manual entry switched off
The athlete asked for all data to come from connected apps. `lib/features.ts` `MANUAL_ENTRY = false` hides the food logger, check-in, workout player and CSV/FIT uploads. Code, API routes and tests stay, so it is one line to bring back.

### 2026-12-17 Connections configured in the app, not in server settings
The Garmin key is pasted in Integrations, checked with Garmin, stored AES-256-GCM encrypted (`FORM_ENCRYPTION_KEY`) and never returned. The Apple Health token is generated in the app, shown once, stored as a SHA-256 hash. Reason: no redeploy to connect a device; secrets never reach the browser after entry. Env vars still override.

### 2026-12-17 Supabase Cron for scheduled sync
`pg_cron` + `pg_net` enabled in project uri-q; job `form-sync` (`15 */3 * * *`) calls `/cron/daily` with the bearer read from Vault secret `form_cron_secret`. Reason: data must update without the app open (§69). The project is shared with uri-kamuti; the job only calls FORM's function.

### 2026-12-17 MyFitnessPal only through Apple Health and Garmin
MyFitnessPal has no public API, and FORM never asks for third-party passwords. Both indirect routes are deduplicated by `dailyIntake`.

### 2026-12-17 Post-workout analysis is deterministic
Comparison with the athlete's own similar runs (±25% distance, 120 days, at least 3): medians, meters per heartbeat. No model, no Garmin metric is re-derived. Garmin fields are shown exactly as reported from the stored raw payload.

### 2026-12 Web app kept, no native iOS
§04 allows keeping a working mobile web architecture. A native app needs a Mac and an Apple Developer account. HealthKit is reached through Health Auto Export instead.

### 2026-12 GitHub Pages + Supabase Edge Function, like NomadPay
Static export on Pages, one Edge Function `api`, Google sign-in through Supabase Auth, deploy from the local machine. No secrets on GitHub. Vercel and Neon removed.

### 2026-12 Separate schema in a shared Supabase project
No free project slot. FORM lives in schema `form` with role `form_app` in uri-q; other projects' tables are untouched.
