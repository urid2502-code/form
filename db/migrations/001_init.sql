-- FORM core schema. Runs on Supabase Postgres in production and on PGlite locally.
-- Every row carries user_id so the single-user MVP can grow to many users.
-- Demo data lives under user_id 'demo' and is never mixed with a real user's rows.

create table if not exists users (
  id text primary key,
  created_at timestamptz not null default now(),
  locale text not null default 'he',
  units text not null default 'metric',
  timezone text not null default 'Asia/Jerusalem',
  is_demo boolean not null default false
);

-- Versioned athlete profile: a new row per change, latest version wins.
create table if not exists profiles (
  user_id text not null references users(id) on delete cascade,
  version integer not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, version)
);

-- One row per external source: connection state shown on the Connected Devices screen.
create table if not exists sources (
  user_id text not null references users(id) on delete cascade,
  provider text not null,              -- garmin | apple_health | myfitnesspal | fit_file
  status text not null default 'not_connected', -- connected | not_connected | error
  last_sync_at timestamptz,
  last_error text,
  meta jsonb not null default '{}'::jsonb,
  primary key (user_id, provider)
);

create table if not exists sync_runs (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  provider text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running', -- running | ok | partial | error
  records integer not null default 0,
  message text
);
create index if not exists sync_runs_user_idx on sync_runs (user_id, started_at desc);

-- Raw payloads, kept so mappings can be re-run if an upstream format changes.
create table if not exists raw_records (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  provider text not null,
  kind text not null,
  external_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  unique (user_id, provider, kind, external_id)
);

-- Normalised daily physiological metrics, one row per metric per source.
create table if not exists daily_metrics (
  user_id text not null references users(id) on delete cascade,
  date date not null,
  metric text not null,   -- hrv_ms, rhr_bpm, sleep_s, sleep_score, steps, stress_avg, body_battery_high, weight_kg, vo2max, resp_rate, spo2
  value double precision not null,
  unit text not null,
  source text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, date, metric, source)
);
create index if not exists daily_metrics_lookup on daily_metrics (user_id, metric, date);

create table if not exists activities (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  source text not null,
  external_id text not null,
  sport text not null,            -- run | strength | ride | walk | swim | other
  name text,
  start_time timestamptz not null,
  local_date date not null,
  duration_s double precision not null,
  distance_m double precision,
  avg_hr double precision,
  max_hr double precision,
  calories double precision,
  elevation_gain_m double precision,
  avg_cadence double precision,
  device_load double precision,   -- the device's own training load figure, shown but not mixed with FORM load
  rpe double precision,
  duplicate_of bigint references activities(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index if not exists activities_user_date on activities (user_id, local_date);

-- Food records. A meal-level row (MyFitnessPal export) or a day total (Apple Health, Garmin).
create table if not exists nutrition_entries (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  source text not null,           -- myfitnesspal_csv | apple_health | garmin | manual
  date date not null,
  meal text,                      -- breakfast | lunch | dinner | snacks | day_total
  logged_at timestamptz,
  name text,
  kcal double precision,
  protein_g double precision,
  carbs_g double precision,
  fat_g double precision,
  fiber_g double precision,
  sugar_g double precision,
  sodium_mg double precision,
  water_ml double precision,
  verified boolean not null default true, -- false = estimated by FORM
  dedup_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, dedup_key)
);
create index if not exists nutrition_user_date on nutrition_entries (user_id, date);

-- Targets: origin 'form' (calculated) or 'myfitnesspal' (imported). Never merged.
create table if not exists nutrition_targets (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  origin text not null,
  effective_from date not null,
  kcal double precision not null,
  protein_g double precision not null,
  carbs_g double precision not null,
  fat_g double precision not null,
  status text not null default 'approved', -- proposed | approved | rejected
  rationale text,
  created_at timestamptz not null default now()
);

create table if not exists checkins (
  user_id text not null references users(id) on delete cascade,
  date date not null,
  energy integer,          -- 1..5
  soreness integer,        -- 1..5
  stress integer,          -- 1..5
  pain_or_illness boolean not null default false,
  notes text,
  modifiers jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists plans (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  date date not null,
  inputs_hash text not null,
  engine text not null,     -- ai | rules
  plan jsonb not null,
  safety jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists plans_user_date on plans (user_id, date, created_at desc);

-- Long-term memory with provenance so the user can see what is measured, said or assumed.
create table if not exists memory_items (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  category text not null,
  content text not null,
  provenance text not null,   -- measured | user | ai_assumption
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists kv (
  user_id text not null references users(id) on delete cascade,
  key text not null,
  value jsonb not null,
  expires_at timestamptz,
  primary key (user_id, key)
);

create table if not exists audit_log (
  id bigserial primary key,
  user_id text not null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
