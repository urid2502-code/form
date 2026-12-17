/**
 * Food recognition benchmark. Compares the configured vision providers on YOUR photos with known weights.
 *
 *   npm run benchmark:food -- ./bench
 *
 * ./bench must contain the photos and truth.json:
 *   [{ "file": "shakshuka.jpg", "kcal": 520, "items": [{ "name": "egg", "grams": 110 }, { "name": "tomato sauce", "grams": 220 }, { "name": "olive oil", "grams": 10 }] }]
 *
 * Providers run when their keys are set: ANTHROPIC_API_KEY (anthropic), OPENAI_API_KEY (openai), GEMINI_API_KEY (gemini).
 * Output: per-provider calorie error, item recall, gram error on matched items, latency and estimated cost, as Markdown.
 * Nothing is uploaded except the photos you put in the folder, to the providers you configured.
 */
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createDb } from "../lib/db";
import { seedReferenceFoods, resolveItems } from "../lib/food/service";
import { recogniseMeal, type VisionProviderId } from "../lib/food/vision";
import { estimateCost } from "../lib/ai-usage";
import { ensureUser } from "../lib/store";
import { matchFood } from "../lib/food/parse-text";
import { allFoodsLite } from "../lib/food/service";

interface Truth { file: string; kcal: number; items: { name: string; grams: number }[] }

async function main() {
  const dir = process.argv[2];
  if (!dir || !existsSync(path.join(dir, "truth.json"))) {
    console.log("Usage: npm run benchmark:food -- <folder with photos and truth.json>");
    process.exit(1);
  }
  const truth: Truth[] = JSON.parse(readFileSync(path.join(dir, "truth.json"), "utf8"));
  const providers: VisionProviderId[] = [];
  if (process.env.ANTHROPIC_API_KEY) providers.push("anthropic");
  if (process.env.OPENAI_API_KEY) providers.push("openai");
  if (process.env.GEMINI_API_KEY) providers.push("gemini");
  if (!providers.length) { console.log("No provider keys set."); process.exit(1); }

  const db = await createDb(undefined, "memory");
  await ensureUser(db, "bench");
  await seedReferenceFoods(db);
  const foods = await allFoodsLite(db, "bench");
  const rows: string[] = ["| Provider | Photos | Median kcal error | Mean kcal error | Item recall | Gram error (matched) | Median latency | Est. cost |", "|---|---|---|---|---|---|---|---|"];

  for (const p of providers) {
    const prev = process.env.FORM_VISION_PROVIDER;
    process.env.FORM_VISION_PROVIDER = p;
    const kcalErr: number[] = [], gramErr: number[] = [], lat: number[] = [];
    let found = 0, total = 0, cost = 0, ok = 0;
    for (const t of truth) {
      const file = path.join(dir, t.file);
      if (!existsSync(file)) { console.warn("missing", file); continue; }
      const mime = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
      const start = Date.now();
      try {
        const rec = await recogniseMeal(p, { mime, b64: readFileSync(file).toString("base64") }, "en", (u) => { cost += estimateCost(u); });
        lat.push(Date.now() - start);
        const resolved = await resolveItems(db, "bench", rec.items.map((i) => ({ name_en: i.name_en, name_he: i.name_he, grams: i.grams, estimated: true })));
        const kcal = resolved.reduce((s, r) => s + (r.nutrients?.kcal ?? 0), 0);
        kcalErr.push(Math.abs(kcal - t.kcal) / t.kcal);
        for (const ti of t.items) {
          total++;
          const truthFood = matchFood(ti.name, foods);
          const hit = resolved.find((r) => (truthFood && r.foodId === truthFood.id) || r.name.toLowerCase().includes(ti.name.toLowerCase()));
          if (hit) { found++; gramErr.push(Math.abs(hit.grams - ti.grams) / ti.grams); }
        }
        ok++;
      } catch (e) {
        console.warn(p, t.file, e instanceof Error ? e.message : e);
      }
    }
    const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
    const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : "—");
    rows.push(`| ${p} | ${ok}/${truth.length} | ${pct(med(kcalErr))} | ${pct(mean(kcalErr))} | ${total ? pct(found / total) : "—"} | ${pct(mean(gramErr))} | ${lat.length ? `${(med(lat) / 1000).toFixed(1)} s` : "—"} | $${cost.toFixed(3)} |`);
    process.env.FORM_VISION_PROVIDER = prev;
  }
  const report = `# FORM food recognition benchmark\n\n${new Date().toISOString()}\n\n${rows.join("\n")}\n\nCalories are calculated from FORM's food database, not by the model, so errors combine recognition, portion estimation and database matching.\n`;
  writeFileSync(path.join(dir, "benchmark-report.md"), report);
  console.log(report);
  await db.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
