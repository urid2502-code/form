# Roadmap and status

Status labels: **Working** (built, tested, deployed), **Partial** (built with a stated gap), **Not built**.
Spec: master prompt §76 (R1/R2/R3). Updated 17 Dec 2026.

## R1
| Item | Status | Notes |
|---|---|---|
| Design system, five-tab navigation | Working | `docs/DESIGN_SYSTEM.md`, QA in `docs/DESIGN_QA_REPORT.md` |
| Today | Working | Readiness (FORM estimate, labelled), sleep/HRV/RHR, plan, fuel, Head Coach |
| Train: week, today, history, library | Working | History rows open the activity screen |
| Activity detail + post-workout analysis | Working | Comparison with similar runs (median pace, HR, meters per beat), Garmin fields as reported, HR zones |
| Strength session detail | Working | Numbered exercises, last-time values |
| Workout player (manual set logging) | Built, hidden | `MANUAL_ENTRY = false`. Garmin's strength sets aren't on the personal API, so strength detail comes from Garmin activities only. |
| Log (nutrition) | Working | Totals and meals from Apple Health / Garmin (MyFitnessPal through them). Manual food logging hidden. |
| Food scanner, barcode, label OCR | Built, hidden | Same flag |
| One-tap check-in | Built, hidden | Same flag. Readiness uses wearable data only while hidden. |
| Progress 7D/30D/90D/1Y, goals, records | Working | Honest scales, weekly buckets for 90D+ |
| Coaches list, Head Coach recommendation | Working | Rules-based plan unless an AI key is set |
| Coach chat | Partial | Needs `ANTHROPIC_API_KEY` (paid). Says so instead of answering. |
| Weekly review | Working | Last week vs the four before, deterministic notes |
| Research | Not built | Screen says so honestly. See `RESEARCH_PIPELINE.md`. |
| The Grill onboarding | Working | Step by step, skip and resume |
| Profile, integrations, notifications | Working | Garmin and Apple Health connect from the app |
| Google sign-in (owner only) | Working | Supabase Auth |
| Garmin sync | Working | Every 3 h via Supabase Cron + on app open. First real connection still to be done by the athlete. |
| Apple Health | Working (server) | Needs Health Auto Export on the iPhone. No native app. |
| MyFitnessPal | Working (indirect) | Through Apple Health and Garmin. No public API exists. |
| Morning brief / push notifications | Not built | Cron exists now, so a morning job is the next step |
| Offline | Partial | Workout queue offline; views need network |

## R2 (not started)
Full research pipeline and RAG, personal response engine, digital twin, periodization, efficiency modes, plateau detection, forecasting, what-if simulator, calendar, outdoor/weather, weekly coach meeting with AI, authorized Garmin export.

## R3 (not started)
Voice, biomechanics, smart kitchen, watch companion, experiments, supplements, long-term optimization, native iOS app with HealthKit.
