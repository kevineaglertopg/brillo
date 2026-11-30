-- Brillo · core schema
-- Money is CLP (integer). Brillo never custodies funds: `payments` mirrors the
-- state held by the payment provider (PSP); `ledger_entries` is the accounting
-- record of how each booking's money was split.


-- ───────────────────────── users ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'client' check (role in ('client', 'cleaner', 'support', 'admin')),
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text,
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

-- contact + tax data: only the owner and staff can read it
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text check (char_length(phone) <= 30),
  rut text check (rut ~ '^[0-9]{7,8}-[0-9kK]$'),
  accepted_terms_at timestamptz,
  accepted_terms_version text
);

create table public.cleaner_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'in_review', 'verified', 'rejected')),
  id_verified boolean not null default false,
  selfie_verified boolean not null default false,
  background_checked boolean not null default false,
  payout_ready boolean not null default false,
  -- seller/collector account at the PSP (e.g. Mercado Pago user id after OAuth)
  psp_account_id text,
  comunas text[] not null default '{}',
  equipment text[] not null default '{}',
  bio text not null default '' check (char_length(bio) <= 1000),
  availability jsonb not null default '{}',
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  jobs_completed int not null default 0,
  penalties int not null default 0,
  -- BYOC: cleaner brought by a host can only work for that host
  invited_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── properties ─────────────────────────
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  comuna text not null,
  kind text not null default 'Departamento',
  sqm int not null check (sqm between 10 and 2000),
  beds int not null check (beds between 0 and 20),
  baths int not null check (baths between 0 and 20),
  notes text not null default '' check (char_length(notes) <= 2000),
  equipment_by text not null default 'cleaner' check (equipment_by in ('client', 'cleaner')),
  ical_url text check (ical_url is null or ical_url ~ '^https://'),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.properties (owner_id);

-- exact address and door/lockbox codes: revealed only to the assigned cleaner
create table public.property_access (
  property_id uuid primary key references public.properties (id) on delete cascade,
  address text not null check (char_length(address) <= 300),
  instructions text not null default '' check (char_length(instructions) <= 2000)
);

-- ───────────────────────── bookings ─────────────────────────
create sequence public.booking_code_seq start 1001;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('R-' || nextval('public.booking_code_seq')),
  property_id uuid not null references public.properties (id),
  client_id uuid not null references public.profiles (id),
  cleaner_id uuid references public.profiles (id),
  mode text not null check (mode in ('market', 'direct', 'byoc')),
  recurrence text not null default 'none' check (recurrence in ('none', 'weekly', 'biweekly', 'monthly')),
  series_id uuid,
  cleaning_type text not null check (cleaning_type in ('turnover', 'deep')),
  extras text[] not null default '{}',
  equipment_by text not null check (equipment_by in ('client', 'cleaner')),
  comuna text not null,
  starts_at timestamptz not null,
  deadline_at timestamptz,
  notes text not null default '' check (char_length(notes) <= 2000),
  source text not null default 'manual' check (source in ('manual', 'ical', 'recurring')),
  status text not null default 'open'
    check (status in ('requested', 'open', 'accepted', 'in_progress', 'submitted', 'disputed', 'completed', 'cancelled', 'refunded')),
  payment_state text not null default 'pending'
    check (payment_state in ('pending', 'authorized', 'captured', 'partially_refunded', 'refunded', 'voided')),
  price jsonb not null,
  total int not null check (total > 0),
  cleaner_pay int not null check (cleaner_pay >= 0),
  bonus int not null default 0 check (bonus >= 0),
  tip int not null default 0 check (tip >= 0),
  checked_in_at timestamptz,
  submitted_at timestamptz,
  review_deadline timestamptz,
  dispute jsonb,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('accepted', 'in_progress', 'submitted', 'requested') or cleaner_id is not null)
);
create index on public.bookings (client_id, starts_at desc);
create index on public.bookings (cleaner_id, starts_at desc);
create index on public.bookings (status, starts_at) where status in ('open', 'requested');
create index on public.bookings (review_deadline) where status = 'submitted';

create table public.booking_tasks (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  position int not null,
  zone text not null,
  label text not null,
  done boolean not null default false,
  done_at timestamptz,
  unique (booking_id, position)
);

create table public.booking_photos (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('before', 'after', 'issue')),
  storage_path text not null,
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index on public.booking_photos (booking_id);

create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  actor_id uuid,
  text text not null,
  created_at timestamptz not null default now()
);
create index on public.booking_events (booking_id, id);

create table public.booking_messages (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.booking_messages (booking_id, id);

create table public.dispute_messages (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  author_id uuid,
  author_role text not null check (author_role in ('client', 'cleaner', 'support', 'system')),
  kind text not null check (kind in ('proposal', 'message', 'escalate', 'resolution')),
  refund_pct int check (refund_pct between 0 and 100),
  body text not null default '' check (char_length(body) <= 2000),
  created_at timestamptz not null default now()
);
create index on public.dispute_messages (booking_id, id);

create table public.reviews (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  client_id uuid not null references public.profiles (id),
  cleaner_id uuid not null references public.profiles (id),
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.reviews (cleaner_id);

-- ───────────────────────── money ─────────────────────────
-- Mirror of the PSP payment (the PSP holds the money, not Brillo).
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null default 'booking' check (kind in ('booking', 'tip')),
  provider text not null,
  provider_payment_id text,
  amount int not null check (amount > 0),
  state text not null default 'pending'
    check (state in ('pending', 'authorized', 'captured', 'partially_refunded', 'refunded', 'voided', 'failed')),
  idempotency_key text not null unique default gen_random_uuid()::text,
  last_error text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);
-- at most one live (non-failed) booking payment per booking: prevents double charges
create unique index payments_one_live_per_booking on public.payments (booking_id)
  where kind = 'booking' and state <> 'failed';
create index on public.payments (booking_id);

-- Outbox of instructions to the PSP. Written in the same transaction as the
-- booking change; a worker executes them idempotently and retries on failure.
create table public.payment_ops (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  -- 'payout' = transfer to the cleaner (manual bank batch or PSP split, depending on the provider)
  op text not null check (op in ('authorize', 'capture', 'void', 'refund', 'charge_tip', 'payout')),
  amount int check (amount is null or amount > 0),
  recipient_id uuid references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  attempts int not null default 0,
  idempotency_key text not null unique default gen_random_uuid()::text,
  provider_ref text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payment_ops (status, created_at) where status <> 'succeeded';

create table public.ledger_entries (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete restrict,
  type text not null check (type in ('client_charge', 'client_refund', 'cleaner_payout', 'platform_revenue', 'platform_bonus_cost', 'tip')),
  amount int not null check (amount > 0),
  party text not null check (party in ('client', 'cleaner', 'platform')),
  description text not null,
  created_at timestamptz not null default now()
);
create index on public.ledger_entries (booking_id);

-- ───────────────────────── misc ─────────────────────────
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  text text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, id desc);

create table public.platform_settings (
  id int primary key default 1 check (id = 1),
  settings jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (1);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
