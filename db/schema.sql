create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  goal text not null,
  crowd int not null,
  may_submit boolean not null default false,
  status text not null default 'visiting',
  budget numeric not null default 2,
  cost numeric not null default 0,
  title text,
  problem text,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create table if not exists visits (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs on delete cascade,
  seat int not null,
  persona jsonb not null,
  status text not null default 'waiting',
  attempts int not null default 0,
  lease_until timestamptz,
  ending text,
  last_page text,
  started_at timestamptz,
  finished_at timestamptz,
  unique (run_id, seat)
);
alter table visits add column if not exists goal_outcome text check (goal_outcome in ('completed', 'ready'));
create index if not exists visits_waiting on visits (status, lease_until);
create table if not exists steps (
  visit_id uuid not null references visits on delete cascade,
  n int not null,
  page text not null,
  title text not null,
  thought text not null,
  patience int not null,
  action text not null,
  target text,
  box jsonb,
  result text,
  snag text,
  snag_kind text,
  at timestamptz not null default now(),
  primary key (visit_id, n)
);
create table if not exists issues (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs on delete cascade,
  rank int not null,
  title text not null,
  why text not null,
  fix text not null,
  page text not null,
  evidence jsonb not null,
  visitors int not null,
  stopped int not null
);
alter table runs add column if not exists previous_id uuid references runs(id) on delete set null;
create index if not exists runs_previous on runs (previous_id);
alter table issues add column if not exists suggested_rank int;
alter table issues add column if not exists review text check (review in ('confirmed', 'unreproduced', 'dismissed'));
alter table issues add column if not exists reviewed_at timestamptz;
alter table runs add column if not exists shots_expire boolean not null default false;
alter table runs add column if not exists shots_deleted_at timestamptz;
alter table runs add column if not exists source_visit uuid references visits(id) on delete set null;
alter table runs add column if not exists source_issue uuid references issues(id) on delete set null;
alter table runs add column if not exists changed_limit text;
alter table runs add column if not exists owner_id text;
create index if not exists runs_owner_created on runs (owner_id, created_at desc);

create table if not exists api_keys (
  owner_id text primary key,
  encrypted_value bytea not null,
  last4 text not null check (length(last4) = 4),
  secret_version integer not null default 1,
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now()
);
alter table runs add column if not exists grouping_attempts integer not null default 0;
alter table runs add column if not exists stop_reason text;

create table if not exists shots (
  visit_id uuid not null references visits on delete cascade,
  n int not null,
  image bytea not null,
  primary key (visit_id, n)
);
alter table shots alter column image set storage external;

create table if not exists worker_seen (
  id boolean primary key default true check (id),
  at timestamptz not null default now()
);
alter table visits add column if not exists failure_reason text;

create table if not exists visit_limits (
  owner_id text primary key,
  daily_cents integer not null check (daily_cents between 0 and 1500)
);

create table if not exists deleted_visit_usage (
  owner_id text not null,
  created_at timestamptz not null,
  cost numeric not null
);
alter table deleted_visit_usage add column if not exists finished boolean not null default false;
alter table deleted_visit_usage add column if not exists crowd integer;
create index if not exists deleted_usage_owner_created on deleted_visit_usage (owner_id, created_at desc);

create table if not exists closed_accounts (
  owner_id text primary key,
  runs uuid[] not null default '{}',
  closed_at timestamptz not null default now()
);

create table if not exists site_visits (
  site text not null,
  created_at timestamptz not null default now()
);
create index if not exists site_visits_recent on site_visits (site, created_at desc);

create table if not exists release_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  url text not null,
  goal text not null,
  crowd int not null,
  may_submit boolean not null,
  budget numeric not null,
  personas jsonb not null check (jsonb_array_length(personas) = crowd),
  created_at timestamptz not null default now()
);
create unique index if not exists release_checks_unique on release_checks (owner_id, md5(url), goal);
alter table runs add column if not exists release_check_id uuid references release_checks(id) on delete set null;
create index if not exists runs_release_recent on runs (release_check_id, created_at desc) where release_check_id is not null;

create table if not exists preferences (
  owner_id text primary key,
  crowd integer not null default 5 check (crowd in (5,10,25,50,100)),
  shot_days integer not null default 14 check (shot_days in (1,7,14))
);
alter table runs add column if not exists shots_deleted_after integer;
alter table api_keys add column if not exists check_started_at timestamptz;
