# Security

## Access
- **Sign-in:** Google through Supabase Auth. `lib/auth-token.ts` validates the access token with `/auth/v1/user`, requires the email to equal `FORM_OWNER_EMAIL` and an OAuth `amr` claim. Everyone else gets 401.
- **Demo:** `x-form-mode: demo` serves a separate synthetic account (`user_id = 'demo'`) and never writes to the real one.
- **Machine endpoints:** `/cron/daily` needs `Bearer <CRON_SECRET>` (timing-safe compare). `/ingest/apple-health` needs the in-app token (hash compare) or `INGEST_TOKEN`.
- **CORS:** only `ALLOWED_ORIGINS` (the Pages origin).

## Secrets
| Secret | Where |
|---|---|
| `DATABASE_URL`, `CRON_SECRET`, `FORM_ENCRYPTION_KEY`, AI keys | Edge Function secrets, set by `npm run deploy:function` from `.env.local` (gitignored) |
| Garmin key from the app | `kv` table, AES-256-GCM, key derived from `FORM_ENCRYPTION_KEY` |
| Apple Health token | `kv` table, SHA-256 hash only; plain token shown once |
| Cron bearer for pg_cron | Supabase Vault secret `form_cron_secret` |
| Publishable Supabase key | Public by design, in `pages.yml` |

GitHub holds no secrets (5 unused legacy repo secrets still exist; delete them in Settings → Secrets).

## Data
- Every table has `user_id`; RLS is enabled on all tables (the API connects as `form_app`, schema `form`).
- Raw provider payloads are kept in `raw_records`. Export (`/data/export`) and delete-all (`/data/delete`, needs `confirm: "DELETE"`) are in Profile.
- No health values or secrets in logs or error responses.
- Model output can't change prompts or safety rules; every plan passes `reviewPlan` (`lib/agents/safety.ts`).

## To do
- Revoke the Supabase personal access token that was pasted in chat and create a new one for deploys.
- Rotate `FORM_ENCRYPTION_KEY` only together with reconnecting Garmin.
