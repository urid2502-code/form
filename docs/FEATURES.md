# Features: phase 1

## Implemented

**Today screen**
- Greeting, date, sync status, and a demo badge when in demo mode
- Readiness: score, status, confidence, factors with your values against your usual, missing data, and a note that it is not a medical measure. Wearable disagreements are flagged.
- Today's plan: full run structure (warm-up, main set with HR zones, recovery, cool-down, purpose) and strength sessions (exercises, sets, reps, RIR, rest)
- Explanation (what, why with real numbers, how, if things change), plus alternatives
- Modifiers: only run, only lift, both, 30 minutes, tired, great, sore legs, no gym, rest day, pain or illness. The plan recalculates immediately.
- Head Coach message and each specialist's note
- Nutrition: intake against FORM's targets, water, before and after training, next-meal ideas marked as estimates, approval of proposed targets
- Recovery: sleep, HRV and resting HR with your usual values and 14-day sparklines
- The engine label always says whether the plan is AI or rules, and why

**Data:** Garmin Personal API sync, Apple Health ingest (two formats), MyFitnessPal CSV import, FIT import, cross-source deduplication, conflict reporting, baselines, the Connected Devices screen with status, available and missing metrics, and sync history.

**Coaching:** the rules planner (concurrent training, goal priority, time caps), 4 LLM specialists, the Head Coach, the deterministic Safety agent, caching, usage and cost tracking, a monthly limit, and fallbacks.

**Nutrition and food:** dynamic targets (stable base plus day-type adjustment, carbohydrate floors, capped deficit), the approval flow, completeness-aware underfueling detection, and the Nutrition screen. The food logger offers scan meal (AI), scan barcode (camera, cache, Open Food Facts, label photo), label OCR on the phone (Hebrew and English, per 100 g or per serving), voice, typed text (free bilingual parser, optional AI), search (local, USDA), recent foods, saved meals with one-tap logging, gram editing with instant recalculation, offline queue and offline recent foods.

**Platform:** Hebrew (RTL, the default) and English, light and dark mode, reduced motion, accessible labels, a mobile-first design system, demo mode, data export and delete, an audit log, and 42 automated tests.

## Not built yet (next phases)

- **Research department** (phase 2): PubMed, Europe PMC, OpenAlex and Crossref pipeline, evidence grading, versioned knowledge base with retrieval, the FORM Research feed, controlled changes that need your approval, and tracking of your individual responses
- **The Grill** conversational onboarding (the Profile form is used for now), and an editable memory view
- Workout player (sets, rest timer, RPE/RIR logging, PRs), so the plan has no "Start workout" button yet
- Coach chat screens, the weekly coaching board with drag-and-drop, weekly report, progress and analytics charts
- Push notifications
- A native iOS app with HealthKit (needs a Mac with Xcode)

## Known limitations

- Garmin, Apple Health (HAE), Open Food Facts, USDA and the AI providers were not reachable from the build environment. Their adapters are tested with mocked and recorded responses only.
- The food recognition benchmark has not been run (it needs your photos with known weights).
- Reference food values are generic averages. For packaged foods, scanning the barcode or label is more accurate.
- The rate limiter is in-memory, per server instance.
