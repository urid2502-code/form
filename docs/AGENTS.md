# Agents

FORM's "agents" are split by what they are good at. Calculation and data handling are deterministic code. Judgement and explanation go to language models, inside fixed contracts.

| # | Agent | Kind | Where | Responsibility |
|---|---|---|---|---|
| 1 | Fuel: Nutrition Coach | LLM | `lib/agents/specialists.ts` | Pre- and post-workout fueling and next-meal ideas within the remaining targets. Respects allergies. Never extreme restriction. |
| 2 | Atlas: Strength Coach | LLM | same | Today's strength session: equipment, RIR by intensity, no heavy legs when fatigued or before hard runs. |
| 3 | Pace: Running Coach | LLM | same | Today's run: type, zones from individual data, full structure. Readiness is an upper limit. |
| 4 | Reset: Recovery Coach | LLM | same | Trend-based recovery reading, the actual contributing factors, one sleep action, optional mobility. |
| 5 | Health Data Intelligence | code | `lib/sync.ts`, `lib/engine/dedup.ts`, `baselines.ts` | Collect, keep raw, normalise units and timestamps, dedupe, resolve conflicts, build baselines. |
| 6 | Readiness & Training Load | code | `lib/engine/readiness.ts`, `load.ts` | Explainable readiness with confidence and missing data. ACWR and load flags. |
| 7 | FORM: Head Coach | LLM | `lib/agents/orchestrator.ts` | Merges the specialists into one plan and resolves conflicts by goal priority, readiness, time and double-session preference. |
| 8 | Personal Memory | schema | `profiles` (versioned), `memory_items` (provenance: measured, user, or AI assumption) | Profile and preferences. The memory UI comes with The Grill (phase 2). |
| 9 | Safety & Quality | code | `lib/agents/safety.ts` | Checks every plan, AI or rules, before display. |
| 10 | Nutrition Intelligence | code | `lib/engine/nutrition.ts` | Source choice and deduplication, completeness (none, in progress, partial, likely complete), underfueling detection from complete days only, targets. |

## One planning round (bounded)

```
rules draft (decideDay + composeRulesPlan)
   └─► Pace, Atlas, Reset, Fuel     in parallel, each forced to its own JSON schema
         └─► Head Coach             forced to DailyPlanSchema
               └─► Safety           replaces the plan or individual texts if needed
```

- A specialist gets the compact context and the draft. It never sees your name, raw history or identifiers.
- If fewer than 2 specialists answer, or the Head Coach fails, the safe rules plan is shown with the reason (`ai_failed`).
- There are no loops between agents and no free conversation: one round, at most 5 calls.

## Safety checks (`reviewPlan`)

Session-level checks. Any failure replaces the whole plan with the rules plan:
- no training with pain or illness, and the message points to a professional
- nothing harder than readiness allows (`easy` means no tempo, threshold, intervals or long run; `moderate` means no intervals or threshold)
- load spikes and run-volume jumps block very hard runs
- fatigued legs block lower-body strength, intervals, threshold and long runs
- the time cap and session count are respected, and easy days get at most 3 sets

Text-level checks. Only the affected text is replaced:
- **invented measurements**: every number with a unit (ms, bpm, h, kcal, km, in Hebrew or English) must match a value in the context
- unsafe food advice (fasting, skipping meals, laxatives and similar) and anything in your avoid list are removed
- meal ideas over the remaining budget are dropped

## External content is data

Photos, labels, typed meals and (in phase 2) research papers are wrapped and labelled as data in prompts. They cannot change agent instructions, and any output they produce goes through the same schema and safety checks.
