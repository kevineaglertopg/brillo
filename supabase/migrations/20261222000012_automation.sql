-- Daily operation: cleaner payouts in one approval, alerts outside the app,
-- replacement offers one person at a time, Naki's receipts and support replies.
--
-- Only adds tables, one column and one allowed value: code already in production
-- keeps working before this release is deployed. Every new table is only reachable
-- by the server (service role), which checks who is asking.

-- ───────── payouts ─────────
-- The holder is always the cleaner: name and RUT come from their profile, not from here.
create table public.payout_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  bank text not null check (char_length(bank) between 2 and 60),
  account_type text not null check (account_type in ('corriente', 'vista')),
  account_number text not null check (account_number ~ '^[0-9]{4,20}$'),
  -- set when an existing account is replaced, so that the next payout is looked at twice
  changed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.payout_batches (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  approved_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- One bank transfer to one person. Its id is the idempotency key sent to the provider.
create table public.payout_transfers (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.payout_batches (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id),
  amount int not null check (amount > 0),
  op_ids uuid[] not null,
  -- account at the time of approval; the number is cut to its last digits once the transfer is settled
  account jsonb not null,
  -- 'review': the provider never confirmed the result. A person must check before paying again
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'review')),
  attempts int not null default 0,
  provider_ref text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payout_transfers (batch_id);
create index on public.payout_transfers (status, updated_at) where status in ('pending', 'review');

-- 'sending': the payout is inside an approved transfer, so it can't be paid a second time
alter table public.payment_ops drop constraint payment_ops_status_check;
alter table public.payment_ops add constraint payment_ops_status_check
  check (status in ('pending', 'manual', 'sending', 'succeeded', 'failed'));

-- ───────── alerts by email and WhatsApp ─────────
create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email boolean not null default true,
  -- WhatsApp only with the person's express consent
  whatsapp boolean not null default false,
  lang text not null default 'es' check (lang in ('es', 'en')),
  updated_at timestamptz not null default now()
);

-- The default marks notifications that already exist as handled; new ones start as null.
alter table public.notifications add column dispatched_at timestamptz default now();
alter table public.notifications alter column dispatched_at drop default;
create index on public.notifications (id) where dispatched_at is null;

create table public.outbound_messages (
  id bigint generated always as identity primary key,
  notification_id bigint references public.notifications (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  recipient text not null check (char_length(recipient) <= 200),
  subject text not null default '',
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'simulated', 'failed')),
  attempts int not null default 0,
  provider_ref text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (notification_id, channel)
);
create index on public.outbound_messages (status, id) where status = 'queued';

-- ───────── replacement offers ─────────
create table public.replacement_offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  cleaner_id uuid not null references public.profiles (id) on delete cascade,
  position int not null,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'expired', 'closed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, cleaner_id)
);
create unique index replacement_offers_one_open on public.replacement_offers (booking_id) where status = 'offered';
create index on public.replacement_offers (cleaner_id) where status = 'offered';

-- ───────── Naki's receipts ─────────
create sequence public.simulated_folio_seq;
create table public.tax_documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  -- the host's service fee or the cleaner's commission
  concept text not null check (concept in ('client_fee', 'cleaner_commission')),
  recipient_id uuid not null references public.profiles (id),
  net int not null check (net >= 0),
  iva int not null check (iva >= 0),
  total int not null check (total > 0 and total = net + iva),
  -- month in Chile, YYYY-MM
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  provider text not null,
  folio text not null,
  created_at timestamptz not null default now(),
  unique (booking_id, concept)
);
create index on public.tax_documents (period);

create table public.monthly_reports (
  period text primary key check (period ~ '^\d{4}-\d{2}$'),
  totals jsonb not null,
  created_at timestamptz not null default now()
);
create table public.automation_config (
  id int primary key default 1 check (id = 1),
  accountant_email text check (char_length(accountant_email) <= 200)
);
insert into public.automation_config (id) values (1);

-- ───────── support ─────────
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- 'bot': only automatic replies so far · 'open': waiting for a person · 'answered': a person replied
  status text not null default 'bot' check (status in ('bot', 'open', 'answered', 'closed')),
  topic text not null default '' check (char_length(topic) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.support_tickets (status, updated_at);
create unique index support_tickets_one_active on public.support_tickets (user_id) where status <> 'closed';

create table public.support_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author text not null check (author in ('user', 'bot', 'staff')),
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.support_messages (ticket_id, id);

-- ───────── access ─────────
do $$
declare t text;
begin
  foreach t in array array['payout_accounts', 'payout_batches', 'payout_transfers', 'notification_prefs', 'outbound_messages',
    'replacement_offers', 'tax_documents', 'monthly_reports', 'automation_config', 'support_tickets', 'support_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
revoke all on sequence public.simulated_folio_seq from anon, authenticated;
grant usage on sequence public.simulated_folio_seq to service_role;
