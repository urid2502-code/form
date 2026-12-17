# Known limitations

Honest list, per master prompt §80. Updated 17 Dec 2026.

## Data
- **Not yet run against the real accounts.** Garmin and Apple Health adapters are tested with mocked responses. The first real connection may reveal field-mapping issues; raw payloads are stored so mappings can be fixed and re-run.
- **Garmin personal tier:** no Training Readiness, Training Status, recovery time, workout push to the watch, or strength sets (exercise/sets/reps/weight). Strength activities show duration and HR only.
- **Garmin activity details** (training effect, dynamics, zones) come from the activity list payload. Fields Garmin omits there are shown as missing, not estimated. Per-second streams, laps and splits are not fetched.
- **MyFitnessPal** arrives as daily totals (Apple Health / Garmin), not per meal or per food.
- **Apple Health** needs Health Auto Export on the iPhone; REST automations may need its paid tier. A web app cannot read HealthKit directly.

## Product
- Manual entry is hidden (`MANUAL_ENTRY = false`): no check-in, so readiness uses wearable data only; no FIT/CSV upload in the UI.
- Coach chat and AI planning need `ANTHROPIC_API_KEY` (paid, not set). The rules engine plans meanwhile and the UI says so.
- Research pipeline, morning brief and push notifications are not built.
- Weekly review is deterministic numbers and notes, not an AI meeting.
- Offline: only the workout queue works offline; screens need the network.

## Platform
- Single user (the owner's Google account). Demo account is separate synthetic data.
- Rate limiting is in memory per Edge Function instance.
- Supabase project uri-q is shared with uri-kamuti (separate schema, shared function secrets namespace, shared cron).
