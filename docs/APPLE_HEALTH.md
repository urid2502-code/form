# Apple Health → FORM

Apple Health keeps data on the iPhone. A web app cannot read it directly, so the phone sends it to FORM:

```
POST https://<project-ref>.supabase.co/functions/v1/api/ingest/apple-health
Authorization: Bearer fah_…
Content-Type: application/json
```

In FORM, open **Profile → Integrations → Apple Health → Create connection**. The screen shows the URL and the token once, with copy buttons. Only a SHA-256 hash of the token is stored. **New token** replaces it (the old one stops working) and **Disconnect** revokes it. An `INGEST_TOKEN` server setting, if present, also keeps working.

Data is only ever written to your real account, never to the demo account. Sending the same days again is safe because every record is upserted.

## Option A: Health Auto Export app (recommended, runs in the background)

1. Install **Health Auto Export – JSON+CSV** from the App Store. REST automations need its premium tier.
2. Create an automation of type **REST API**:
   - URL: the address above
   - Header: `Authorization` = `Bearer fah_…` (the token from the Integrations screen)
   - Format **JSON**, Aggregate data: **Day**, Period: **Since last sync** or **Last 7 days**
   - Metrics: Heart Rate Variability, Resting Heart Rate, Sleep Analysis, Step Count, Weight, VO2 Max, Respiratory Rate, Blood Oxygen, Dietary Energy, Protein, Carbohydrates, Total Fat, Fiber, Dietary Sugar, Sodium, Dietary Water
   - Workouts: on
3. Set it to run every few hours.

FORM reads this app's JSON format directly (`data.metrics[]`, `data.workouts[]`).

## Option B: an iOS Shortcut (free)

Build a Shortcut that collects samples and sends FORM's simple format:

```json
{
  "samples": [
    { "type": "heart_rate_variability", "value": 54, "date": "2026-12-17" },
    { "type": "resting_heart_rate", "value": 50, "date": "2026-12-17" },
    { "type": "sleep_hours", "value": 7.2, "date": "2026-12-17" },
    { "type": "dietary_energy", "value": 2150, "date": "2026-12-16", "source": "MyFitnessPal" },
    { "type": "protein", "value": 128, "date": "2026-12-16", "source": "MyFitnessPal" }
  ],
  "workouts": [
    { "type": "running", "start": "2026-12-17T06:02:00+02:00", "durationMin": 46, "distanceKm": 8.1, "avgHr": 146 }
  ]
}
```

Use **Find Health Samples** for each type, take each day's value, build the dictionary, and send it with **Get Contents of URL** (method POST, the two headers above). A **Personal Automation** (for example "when I stop my alarm") can run it every morning.

Supported `type` values: `heart_rate_variability`, `resting_heart_rate`, `step_count`, `body_mass`, `vo2_max`, `respiratory_rate`, `blood_oxygen_saturation`, `body_fat_percentage`, `sleep_hours`, `dietary_energy`, `protein`, `carbohydrates`, `total_fat`, `fiber`, `dietary_sugar`, `sodium`, `dietary_water`.

## MyFitnessPal through Apple Health

In MyFitnessPal, open Settings → Sharing & Privacy → Apple Health, and allow it to write nutrition. FORM then receives MyFitnessPal's daily totals with the source name "MyFitnessPal". When a MyFitnessPal CSV export covers the same day, the export's meal-level data is used and the Apple Health copy is not counted again.
