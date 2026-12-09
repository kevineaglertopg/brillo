-- Client levels earned by usage, and prepay by bank transfer for enabled accounts
--
-- There is one public offer: pay per turn, every guarantee included. Frequent
-- clients move up to Plus (4+ turns a month) or Pro (10+) automatically and are
-- told when it happens; nothing is sold. Accounts enabled by an admin (offices,
-- property managers) may prepay by transfer with a lower client fee.

alter table public.profiles
  add column client_level text not null default 'basic' check (client_level in ('basic', 'plus', 'pro')),
  add column client_level_since timestamptz,
  add column prepay_enabled boolean not null default false;

-- level at booking time: sets how early the replacement guarantee kicks in
alter table public.bookings
  add column client_level text not null default 'basic' check (client_level in ('basic', 'plus', 'pro'));

-- users can only update full_name and avatar_url on profiles (column grants in
-- 20261130000002_security.sql), so levels and prepay can't be self-assigned.
