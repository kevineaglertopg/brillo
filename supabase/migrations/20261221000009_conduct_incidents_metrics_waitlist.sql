-- Cleaner conduct code, incident reports, cookie-consented metrics and the
-- pre-launch waitlist. Only adds columns and tables: code already in
-- production keeps working before this release is deployed.

-- ───────── conduct code ─────────
-- Set only by the server when the cleaner presses "Acepto" (not in the column
-- grants of 20261130000002_security.sql, so users can't write it directly).
alter table public.cleaner_profiles
  add column conduct_version text,
  add column conduct_accepted_at timestamptz;

-- ───────── incident reports ─────────
-- accidental_damage: the cleaner reports something they broke (honesty path, no penalty).
-- missing_item: the host reports that something is missing after a cleaning.
-- safety: either side reports a safety problem (harassment, unsafe place, etc.).
create table public.incident_reports (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id),
  reporter_role text not null check (reporter_role in ('client', 'cleaner')),
  kind text not null check (kind in ('accidental_damage', 'missing_item', 'safety', 'other')),
  detail text not null check (char_length(detail) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'closed')),
  resolution text check (char_length(resolution) <= 2000),
  closed_by uuid references public.profiles (id),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.incident_reports (status, created_at desc);
create index on public.incident_reports (booking_id);

alter table public.incident_reports enable row level security;
create policy incident_reports_read on public.incident_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff());
-- writes go through the service (it checks the booking and notifies the right people)
revoke insert, update, delete on public.incident_reports from anon, authenticated;

-- ───────── metrics (only for visitors who accept metric cookies) ─────────
-- No IP address and no user agent are stored. visitor_id is the random id of
-- the "naki_vid" cookie; null for aggregate events such as a rejected banner.
create table public.analytics_events (
  id bigint generated always as identity primary key,
  visitor_id uuid,
  user_id uuid references public.profiles (id) on delete set null,
  name text not null check (name ~ '^[a-z_]{2,40}$'),
  path text not null default '' check (char_length(path) <= 300),
  referrer text check (char_length(referrer) <= 200),
  utm_source text check (char_length(utm_source) <= 80),
  utm_medium text check (char_length(utm_medium) <= 80),
  utm_campaign text check (char_length(utm_campaign) <= 80),
  device text check (device in ('mobile', 'tablet', 'desktop')),
  created_at timestamptz not null default now()
);
create index on public.analytics_events (created_at desc);
create index on public.analytics_events (name, created_at desc);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;

-- ───────── pre-launch waitlist ─────────
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text not null default '' check (char_length(name) <= 120),
  segment text not null check (segment in ('host', 'manager', 'home', 'office', 'cleaner')),
  comuna text not null default '' check (char_length(comuna) <= 60),
  properties int check (properties between 0 and 1000),
  source text check (char_length(source) <= 80),
  created_at timestamptz not null default now()
);
create unique index waitlist_email_unique on public.waitlist (lower(email));

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
