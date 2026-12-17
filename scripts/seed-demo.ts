/** Seeds the separate demo account (user "demo") with synthetic data. Run: npm run demo:seed */
import { createDb } from "../lib/db";
import { seedDemo } from "../lib/demo";
import { seedReferenceFoods } from "../lib/food/service";

async function main() {
  const db = await createDb(process.env.DATABASE_URL);
  await seedReferenceFoods(db);
  await seedDemo(db);
  console.log("Demo account seeded (user_id = demo). Real data was not touched.");
  await db.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
