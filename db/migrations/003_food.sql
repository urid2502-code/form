-- FORM Food Intelligence: personal food database, saved meals, item-level logs, AI usage and budget.

-- Foods: shared reference rows (user_id = '*') and each athlete's own confirmed products.
create table if not exists foods (
  id bigserial primary key,
  user_id text not null default '*',
  name_en text,
  name_he text,
  brand text,
  aliases text not null default '',      -- lowercase search terms in both languages
  barcode text,
  kcal_100 double precision not null,
  protein_100 double precision not null,
  carbs_100 double precision not null,
  fat_100 double precision not null,
  fiber_100 double precision,
  sugar_100 double precision,
  sodium_mg_100 double precision,
  serving_g double precision,             -- default portion
  serving_label text,                     -- e.g. "1 pita", "1 slice"
  source text not null,                   -- reference | openfoodfacts | usda | label | user
  verified boolean not null default false,
  last_used_at timestamptz,
  use_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists foods_barcode on foods (barcode);
create index if not exists foods_user on foods (user_id);
create unique index if not exists foods_user_barcode on foods (user_id, barcode) where barcode is not null;

-- Logged items belong to a meal (meal_id) and point at the food they were calculated from.
alter table nutrition_entries add column if not exists meal_id text;
alter table nutrition_entries add column if not exists food_id bigint;
alter table nutrition_entries add column if not exists grams double precision;
alter table nutrition_entries add column if not exists method text;  -- photo | barcode | label | voice | text | search | saved

create table if not exists saved_meals (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  name text not null,
  kind text not null default 'meal',      -- meal | recipe
  servings double precision not null default 1,
  items jsonb not null,                   -- [{ foodId, name, grams }]
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists ai_usage (
  id bigserial primary key,
  user_id text not null,
  at timestamptz not null default now(),
  feature text not null,                  -- coaching | meal_photo | label | text_parse
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  est_cost_usd double precision not null default 0
);
create index if not exists ai_usage_user_at on ai_usage (user_id, at);

alter table foods enable row level security;
alter table saved_meals enable row level security;
alter table ai_usage enable row level security;
