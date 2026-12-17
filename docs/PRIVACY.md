# Privacy and security

- **Your own database.** Data lives in your Supabase Postgres, which is encrypted at rest by Supabase and reached over TLS. Row-level security is on for every table with no policies, so only FORM's server, using the connection string, can read it.
- **Keys stay on the server.** Garmin, AI and database keys are environment variables. Nothing secret reaches the browser.
- **Login.** Google sign-in through Supabase Auth. The browser sends the Supabase access token as `Authorization: Bearer`; the API asks Supabase Auth whose it is and lets in only `FORM_OWNER_EMAIL` with a Google (OAuth) session, not an email/password one. The API answers browsers only from the GitHub Pages origin (CORS). Machine endpoints use their own bearer tokens: the Apple Health token created in Integrations (stored only as a SHA-256 hash; `INGEST_TOKEN` also works) and `CRON_SECRET` for the scheduled sync. The Garmin key pasted in Integrations is stored AES-256-GCM encrypted and never sent back to the browser.
- **What the AI sees.** A compact daily context: profile essentials without your name, today's metrics, baselines, load summary, last 7 days of sessions (type, duration, distance, average HR), today's nutrition totals, and your check-in. No raw history, no identifiers. Meal and label photos go to the AI provider only when you scan with AI enabled, and FORM does not store them.
- **Consent.** Coaching AI only runs if a key is configured and it is switched on. Paid food AI features are off by default. All AI use is tracked with an estimated cost and stopped at your monthly limit.
- **Your control.** Profile → Export all my data (JSON). Profile → Delete all my data (needs typing DELETE) removes every row. Important operations are written to `audit_log`.
- **Logs.** Error handlers log the error type only, never request bodies or health values. API errors return codes, not stack traces.
- **Input handling.** Every API body is validated with Zod. Uploads have size limits. Typed meal text is wrapped as data in prompts.
- **Not medical.** Readiness and targets are training guides. Pain or illness stops training advice and points to a professional.
