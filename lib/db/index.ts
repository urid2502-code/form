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
  const schema = process.env.DATABASE_SCHEMA;
  if (url && schema) await assertSchema(db, schema);
  await migrate(db);
  return db;
}

/**
 * When FORM shares a database with another app, it must live in its own schema: `create table if not exists`
 * would otherwise silently reuse the other app's tables of the same name. Refuse to start instead.
 */
export async function assertSchema(db: Db, expected: string) {
  const [row] = await db.query<{ schema: string | null }>("select current_schema() as schema");
  const actual = row?.schema ?? null;
  if (actual !== expected) {
    throw new Error(`Database schema is "${actual ?? "none"}" but DATABASE_SCHEMA is "${expected}". Connect as a role whose search_path is ${expected} (see README, "Supabase").`);
  }
}

/** libpq-style options that postgres.js would otherwise send to the server as settings (Neon adds these). */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of ["sslmode", "channel_binding", "pgbouncer", "connect_timeout"]) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return url;
  }
}

async function createPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const local = /localhost|127\.0\.0\.1/.test(url);
  // Serverless: one connection, no prepared statements (works with Neon and Supabase poolers).
  const sql = postgres(cleanUrl(url), { ssl: local ? false : "require", max: 1, prepare: false, idle_timeout: 20, connect_timeout: 15, onnotice: () => {} });
  // Queries run one at a time: parallel unnamed statements through a transaction pooler can interleave and hang.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = chain.then(fn, fn);
    chain = p.catch(() => undefined);
    return p;
  };
  return {
    async query<T>(q: string, params: unknown[] = []) {
      return serial(async () => (await sql.unsafe(q, params as never[])) as unknown as T[]);
    },
    async exec(q: string) {
      await serial(() => sql.unsafe(q));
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

/** Several serverless instances may start at once: migrations are idempotent and retried. */
export async function migrate(db: Db) {
  for (let attempt = 1; ; attempt++) {
    try {
      await migrateOnce(db);
      return;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

/** Set by scripts/build-api.mjs: the Edge Function has no db/migrations folder, so the SQL is embedded at build time. */
declare const __FORM_MIGRATIONS__: { name: string; sql: string }[] | undefined;

function loadMigrations(): { name: string; sql: string }[] {
  if (typeof __FORM_MIGRATIONS__ !== "undefined") return __FORM_MIGRATIONS__;
  const dir = path.join(process.cwd(), "db", "migrations");
  return readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((name) => ({ name, sql: readFileSync(path.join(dir, name), "utf8") }));
}

async function migrateOnce(db: Db) {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  for (const m of loadMigrations()) {
    if (done.has(m.name)) continue;
    await db.exec(m.sql);
    await db.query("insert into schema_migrations (name) values ($1) on conflict (name) do nothing", [m.name]);
  }
}

export async function audit(db: Db, userId: string, action: string, detail: Record<string, unknown> = {}) {
  await db.query("insert into audit_log (user_id, action, detail) values ($1, $2, $3::text::jsonb)", [userId, action, JSON.stringify(detail)]);
}
