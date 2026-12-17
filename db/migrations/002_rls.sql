-- FORM talks to the database only from its own server, over the Postgres connection string.
-- Turning on row level security with no policies means Supabase's public REST/anon key
-- can read nothing from these tables, even if that key leaks.
alter table users enable row level security;
alter table profiles enable row level security;
alter table sources enable row level security;
alter table sync_runs enable row level security;
alter table raw_records enable row level security;
alter table daily_metrics enable row level security;
alter table activities enable row level security;
alter table nutrition_entries enable row level security;
alter table nutrition_targets enable row level security;
alter table checkins enable row level security;
alter table plans enable row level security;
alter table memory_items enable row level security;
alter table kv enable row level security;
alter table audit_log enable row level security;
alter table schema_migrations enable row level security;
