/** Applies db/migrations to DATABASE_URL (Supabase) or to the local PGlite database. Run: npm run migrate */
import { createDb } from "../lib/db";

async function main() {
  const db = await createDb(process.env.DATABASE_URL);
  console.log(process.env.DATABASE_URL ? "Migrations applied to DATABASE_URL" : "Migrations applied to local PGlite (.data/pglite)");
  await db.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
