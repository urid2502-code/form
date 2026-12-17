# External integrations: what is available and what needs approval

Checked December 2026. The adapters are written against the official documentation and clients and are tested with mocked responses. None has been run against your real Garmin or Apple Health account yet: that happens the first time you connect them.

## How data stays current (no manual entry)

| Source | How it arrives | When |
|---|---|---|
| Garmin | FORM pulls from Garmin's Personal API with the key you paste once in **Integrations** (stored AES-GCM encrypted) | Every 3 hours (Supabase Cron job `form-sync`, 15 past the hour) and when you open the app if the last pull is over 3 hours old. The first pull imports 6 weeks. |
| Apple Health | Your iPhone pushes to `/ingest/apple-health` (Health Auto Export REST automation) with the token from **Integrations** | Whenever the automation runs (hourly is recommended) |
| MyFitnessPal | No API. Its diary reaches FORM through Apple Health (nutrition) and Garmin Connect (food log) | With those two syncs. The same day is counted once (`lib/engine/nutrition.ts`). |

Manual entry (food logger, check-in, workout logger) is switched off with `MANUAL_ENTRY = false` in `lib/features.ts`. The code and API routes remain; set it to `true` to bring them back.

## Garmin: Personal API (official)

- **Access:** a key you create yourself at connect.garmin.com/app/settings/personalApiToken. It is free and needs no approval. Paste it in **Integrations**: FORM checks it with Garmin before saving it, and never sends it back to the browser. A `GARMIN_PERSONAL_API_KEY` server setting overrides the saved key. Garmin describes it as for one person's own data, not commercial multi-user apps.
- **Auth:** `POST /personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>` returns a plain-text JWT, valid for about 24 hours. FORM caches it and refreshes it an hour early. Endpoints follow Garmin's own client (github.com/garmin/connect-personal-api-python).
- **Used:** daily summaries (resting HR, steps, stress, Body Battery), sleep, HRV, weight, VO2 max, activities, hydration, food log, HR zones.
- **Not available:** pushing workouts or courses to the watch (Training and Courses APIs are business tier), and Training Readiness, Training Status and recovery time (not in the personal endpoints).
- **Multi-user later** needs Garmin's business program, which has been paused for new applicants and has onboarding fees. `lib/integrations/garmin/` is a separate adapter, so a business client can replace the personal one.
- **Untested risk:** response nesting varies between endpoints. The mapper searches for the documented field names, and raw payloads are stored so it can be fixed and re-run.

## Apple Health

- No server API. The iPhone sends data via Health Auto Export (paid app tier for REST) or a free iOS Shortcut. See `APPLE_HEALTH.md`.
- A native iOS app with HealthKit (background delivery, anchored queries, writing workouts back) needs a Mac with Xcode and an Apple Developer account. It is not part of this build.

## MyFitnessPal

- **API:** closed. Its developer page says it is not accepting requests for API access. No unofficial login or scraping is used.
- **Route 1:** MyFitnessPal → Apple Health nutrition sharing → FORM. This gives daily totals for calories, macros, fiber, sugar, sodium and water.
- **Route 2:** MyFitnessPal → Garmin Connect (MyFitnessPal's Sync Apps & Devices) → Garmin food log → FORM. Daily totals.
- **Route 3 (off for now):** the Premium CSV export, per-meal values. The upload button is hidden while manual entry is off; `POST /import/mfp` still works.
- **Missing:** individual food names, MyFitnessPal goals (you can type them in Profile, and they are shown separately from FORM's targets), and writing back.
- A future direct API would be another adapter writing the same `nutrition_entries` rows.

## Food databases and AI

| Provider | Use | Access |
|---|---|---|
| Open Food Facts | Barcode lookup, good Israeli coverage | Free, no key. Products are cached and marked unverified until you confirm them. |
| USDA FoodData Central | Generic foods when the local database has no match | Free key: `USDA_FDC_API_KEY` |
| Built-in reference foods | About 50 common Israeli and generic foods, for offline search | Generic average values, labelled "reference" |
| Anthropic / OpenAI / Gemini | Meal photo recognition, label reading fallback, text parsing | Your API key. Off until you enable it in Profile. Usage is tracked against a monthly limit. |
| Passio Nutrition AI, LogMeal | Not integrated | Commercial. Would be added as another `VisionProviderId`. |

**Benchmark:** `npm run benchmark:food -- ./bench` compares the configured providers on your own photos with known weights. It has not been run yet, because it needs real photos with measured portions. No default provider has been chosen on evidence.

## Web-platform limits (compared with native iOS)

- Barcode scanning uses the browser camera with zxing, not AVFoundation. Label OCR uses Tesseract in the browser, not Apple Vision. Both run on the phone.
- Voice uses the browser's speech recognition, where Safari supports it. If it is unavailable, the app says so and offers typing.
- Push notifications are not built. iOS supports web push for Home Screen apps, and this is planned.
