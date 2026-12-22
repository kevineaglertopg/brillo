-- Airbnb calendar: each guest checkout becomes a suggested cleaning
--
-- The calendar link works like a password (anyone who has it can read the listing's
-- calendar) and cleaners can read rows of `properties`, so it lives in its own table.
-- Both tables are only reachable by the server (service role), which checks ownership.
-- `properties.ical_url` was never used and stays empty.

create table public.property_calendars (
  property_id uuid primary key references public.properties (id) on delete cascade,
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  -- Airbnb's file only has dates: the host sets the usual times
  checkout_time text not null default '11:00' check (checkout_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  checkin_time text not null default '15:00' check (checkin_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- last attempt (paces the scheduled reads) and last successful read
  last_attempt_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  check (checkout_time < checkin_time)
);
create index on public.property_calendars (last_attempt_at nulls first);

-- Suggestions are not bookings: unpaid bookings expire after 2 hours.
create table public.calendar_turnovers (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.property_calendars (property_id) on delete cascade,
  event_uid text not null check (char_length(event_uid) <= 300),
  checkout_date text not null check (checkout_date ~ '^\d{4}-\d{2}-\d{2}$'),
  -- another guest arrives the same day
  same_day boolean not null default false,
  status text not null default 'suggested' check (status in ('suggested', 'skipped', 'booked', 'gone')),
  booking_id uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, event_uid)
);
create index on public.calendar_turnovers (property_id, checkout_date);
create index on public.calendar_turnovers (booking_id);

alter table public.property_calendars enable row level security;
alter table public.calendar_turnovers enable row level security;
revoke all on public.property_calendars, public.calendar_turnovers from anon, authenticated;
grant select, insert, update, delete on public.property_calendars, public.calendar_turnovers to service_role;
