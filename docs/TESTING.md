# Testing

```powershell
npm test            # vitest: 60 tests
npm run typecheck
npm run build       # static export (Pages)
npm run build:api   # Edge Function bundle
```

| File | Covers |
|---|---|
| `tests/engine.test.ts` | Pure engine: dedup, baselines, load, readiness, nutrition targets and intake, planner, safety, run comparison, records, weekly review |
| `tests/integration.test.ts` | PGlite + mocked network: Garmin sync and token cache, Apple Health ingest, MyFitnessPal import, food, demo isolation, schema guard, workouts, progress, refresh-on-open |
| `tests/api.test.ts` | Edge router with mocked Supabase Auth: owner-only Google sign-in, demo header, CORS, check-in merge, chat not configured, cron secret, Apple Health token lifecycle, Garmin key check and secrecy |

## Visual QA
Real screenshots, not mockups (§77). With the local API (`npm run api`) and a static build served at `/form`:

1. `NEXT_PUBLIC_BASE_PATH=/form NEXT_PUBLIC_API_URL=http://localhost:8787 npm run build`
2. Serve `out/` under `/form` (any static server).
3. Run the Playwright capture (headless Chrome, demo mode, widths 375/390/393/402/430, he/en, dark + light). It writes `design/screenshots/<lang>-<scheme>-<width>-<screen>.png` and `report.json` (horizontal overflow, small tap targets).
4. Side-by-side comparisons with the references are in `design/comparisons/`.

Results: `docs/DESIGN_QA_REPORT.md`.

## Live check after deploy
`npm run deploy:function` prints `/me → 401`. Then call `/cron/daily` with the cron secret: 200 with the Garmin status.
