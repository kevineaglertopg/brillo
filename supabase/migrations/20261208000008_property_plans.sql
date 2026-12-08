-- Monthly plan per property ("suscripción" for recurring hosts)
--
-- While a plan is active, bookings for that property pay no client fee: once the
-- month is paid, every extra turnover booked in the app costs nothing more, so
-- there is nothing to save by arranging it privately. Until the PSP's recurring
-- billing is set up, plans are paid by bank transfer and activated by an admin.

create sequence public.plan_code_seq start 1001;

create table public.property_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('PLAN-' || nextval('public.plan_code_seq')),
  property_id uuid not null references public.properties (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  -- pending: waiting for the first payment · active: paid until current_period_end · cancelled / expired: closed
  status text not null default 'pending' check (status in ('pending', 'active', 'cancelled', 'expired')),
  monthly_price int not null check (monthly_price > 0),
  current_period_end timestamptz,
  -- host asked to stop: stays active until the end of the paid period, no renewal reminders
  cancel_at_period_end boolean not null default false,
  renewal_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'active' or current_period_end is not null)
);
-- at most one live plan per property
create unique index property_plans_one_live on public.property_plans (property_id) where status in ('pending', 'active');
create index on public.property_plans (status, current_period_end);

-- every payment received for a plan (bank transfer reference recorded by an admin)
create table public.plan_payments (
  id bigint generated always as identity primary key,
  plan_id uuid not null references public.property_plans (id) on delete restrict,
  amount int not null check (amount > 0),
  transfer_ref text not null check (char_length(transfer_ref) between 1 and 100),
  period_start timestamptz not null,
  period_end timestamptz not null,
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index on public.plan_payments (plan_id);

alter table public.property_plans enable row level security;
alter table public.plan_payments enable row level security;

create policy plans_select on public.property_plans for select to authenticated
  using (client_id = auth.uid() or public.is_staff());
create policy plan_payments_select on public.plan_payments for select to authenticated
  using (public.is_staff() or exists (select 1 from public.property_plans p where p.id = plan_id and p.client_id = auth.uid()));

-- all writes go through the service (service role)
revoke insert, update, delete on public.property_plans from anon, authenticated;
revoke insert, update, delete on public.plan_payments from anon, authenticated;
