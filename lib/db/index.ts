import "server-only";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * One small interface over two Postgres drivers:
 * - DATABASE_URL set  -> postgres.js against Supabase (production)
 * - DATABASE_URL unset -> PGlite, a real Postgres compiled to WASM, stored in .data/ (local dev, tests, demo)
 * The same SQL and migrations run on both.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const g = globalThis as unknown as { __formDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__formDb) g.__formDb = createDb(process.env.DATABASE_URL);
  return g.__formDb;
}

export async function createDb(url?: string, dataDir?: string): Promise<Db> {
  const db = url ? await createPostgres(url) : await createPglite(dataDir ?? process.env.PGLITE_DIR ?? ".data/pglite");
  await migrate(db);
  return db;
}

async function createPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { ssl: url.includes("localhost") ? false : "require", max: 5, prepare: false });
  return {
    async query<T>(q: string, params: unknown[] = []) {
      return (await sql.unsafe(q, params as never[])) as unknown as T[];
    },
    async exec(q: string) {
      await sql.unsafe(q);
    },
    async close() {
      await sql.end();
    },
  };
}

async function createPglite(dir: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  let pg;
  if (dir === "memory") {
    pg = new PGlite();
  } else {
    mkdirSync(dir, { recursive: true });
    pg = new PGlite(dir);
  }
  await pg.waitReady;
  return {
    async query<T>(q: string, params: unknown[] = []) {
      const res = await pg.query(q, params as never[]);
      return res.rows as T[];
    },
    async exec(q: string) {
      await pg.exec(q);
    },
    async close() {
      await pg.close();
    },
  };
}

export async function migrate(db: Db) {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    await db.exec(readFileSync(path.join(dir, f), "utf8"));
    await db.query("insert into schema_migrations (name) values ($1)", [f]);
  }
}

export async function audit(db: Db, userId: string, action: string, detail: Record<string, unknown> = {}) {
  await db.query("insert into audit_log (user_id, action, detail) values ($1, $2, $3::jsonb)", [userId, action, JSON.stringify(detail)]);
}
