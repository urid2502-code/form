-- Workout logging, coach conversations and a fuller one-tap check-in.

-- Sets logged in FORM's workout player. Each finished workout is also an `activities` row (source 'form'),
-- so it counts in load and is deduplicated against the Garmin copy of the same session.
create table if not exists workout_sets (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  workout_id text not null,               -- client-generated UUID, makes saving idempotent
  activity_id bigint references activities(id) on delete set null,
  date date not null,
  exercise text not null,
  set_index integer not null,
  weight_kg double precision,             -- null = bodyweight
  reps integer not null,
  rir double precision,
  completed_at timestamptz not null,
  unique (user_id, workout_id, exercise, set_index)
);
create index if not exists workout_sets_user_exercise on workout_sets (user_id, exercise, completed_at desc);
alter table workout_sets enable row level security;

create table if not exists coach_messages (
  id bigserial primary key,
  user_id text not null references users(id) on delete cascade,
  coach text not null,                    -- form | pace | atlas | fuel | reset
  role text not null,                     -- user | coach
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists coach_messages_user_coach on coach_messages (user_id, coach, created_at desc);
alter table coach_messages enable row level security;

alter table checkins add column if not exists motivation integer;     -- 1..5
alter table checkins add column if not exists sleep_quality integer;  -- 1..5
alter table checkins add column if not exists time_min integer;       -- minutes available today
