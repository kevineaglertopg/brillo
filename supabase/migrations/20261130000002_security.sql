-- Brillo · row level security, helper functions, triggers
--
-- Principle: clients read through RLS; every state-changing booking operation
-- goes through the Next.js server (service role), which runs the tested domain
-- state machine and persists the result atomically via apply_booking_transition().

-- ───────────── helpers ─────────────
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and not suspended
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('support', 'admin'), false)
$$;

create or replace function public.is_verified_cleaner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
    where c.user_id = auth.uid() and c.verification_status = 'verified' and not p.suspended
  )
$$;

-- can the current user see this booking?
create or replace function public.can_see_booking(b_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b
    where b.id = b_id and (
      b.client_id = auth.uid()
      or b.cleaner_id = auth.uid()
      or public.is_staff()
      or (b.status = 'open' and b.payment_state in ('authorized', 'captured') and public.is_verified_cleaner()
          and coalesce((select invited_by from public.cleaner_profiles where user_id = auth.uid()), b.client_id) = b.client_id)
    )
  )
$$;

-- ───────────── new user → profile ─────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data ->> 'role', 'client');
begin
  if r not in ('client', 'cleaner') then r := 'client'; end if; -- staff roles are granted manually
  insert into public.profiles (id, role, full_name)
  values (new.id, r, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  insert into public.profile_private (user_id) values (new.id);
  if r = 'cleaner' then
    insert into public.cleaner_profiles (user_id) values (new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── ratings / counters ─────────────
create or replace function public.refresh_cleaner_rating() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.cleaner_profiles c set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where cleaner_id = new.cleaner_id), 0),
    rating_count = (select count(*) from public.reviews where cleaner_id = new.cleaner_id),
    updated_at = now()
  where c.user_id = new.cleaner_id;
  return new;
end $$;
create trigger reviews_refresh_rating after insert or update on public.reviews
  for each row execute function public.refresh_cleaner_rating();

create or replace function public.count_completed_job() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status <> 'completed' and new.cleaner_id is not null then
    update public.cleaner_profiles set jobs_completed = jobs_completed + 1 where user_id = new.cleaner_id;
  end if;
  return new;
end $$;
create trigger bookings_count_completed after update of status on public.bookings
  for each row execute function public.count_completed_job();

-- ───────────── atomic transition (server only) ─────────────
-- Applies the result of the domain state machine in one transaction.
-- Fails with 'version_conflict' if someone else changed the booking meanwhile.
create or replace function public.apply_booking_transition(
  p_booking_id uuid,
  p_expected_version int,
  p_actor_id uuid,
  p_patch jsonb,            -- {status, payment_state, cleaner_id, mode, bonus, tip, submitted_at, review_deadline, checked_in_at, dispute}
  p_ledger jsonb default '[]',
  p_payment_ops jsonb default '[]',
  p_events jsonb default '[]',
  p_notifications jsonb default '[]', -- [{user_id, text}]
  p_penalize uuid default null
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  e jsonb;
begin
  update public.bookings set
    status          = coalesce(p_patch ->> 'status', status),
    payment_state   = coalesce(p_patch ->> 'payment_state', payment_state),
    cleaner_id      = case when p_patch ? 'cleaner_id' then (p_patch ->> 'cleaner_id')::uuid else cleaner_id end,
    mode            = coalesce(p_patch ->> 'mode', mode),
    bonus           = coalesce((p_patch ->> 'bonus')::int, bonus),
    tip             = coalesce((p_patch ->> 'tip')::int, tip),
    submitted_at    = case when p_patch ? 'submitted_at' then (p_patch ->> 'submitted_at')::timestamptz else submitted_at end,
    review_deadline = case when p_patch ? 'review_deadline' then (p_patch ->> 'review_deadline')::timestamptz else review_deadline end,
    checked_in_at   = case when p_patch ? 'checked_in_at' then (p_patch ->> 'checked_in_at')::timestamptz else checked_in_at end,
    dispute         = case when p_patch ? 'dispute' then nullif(p_patch -> 'dispute', 'null'::jsonb) else dispute end,
    version         = version + 1,
    updated_at      = now()
  where id = p_booking_id and version = p_expected_version
  returning * into b;

  if not found then
    raise exception 'version_conflict' using errcode = 'P0001';
  end if;

  for e in select * from jsonb_array_elements(p_ledger) loop
    insert into public.ledger_entries (booking_id, type, amount, party, description)
    values (p_booking_id, e ->> 'type', (e ->> 'amount')::int, e ->> 'party', e ->> 'description');
  end loop;

  for e in select * from jsonb_array_elements(p_payment_ops) loop
    insert into public.payment_ops (booking_id, op, amount, recipient_id)
    values (p_booking_id, e ->> 'kind', nullif(e ->> 'amount', '')::int, nullif(e ->> 'recipient_id', '')::uuid);
  end loop;

  for e in select * from jsonb_array_elements(p_events) loop
    insert into public.booking_events (booking_id, actor_id, text) values (p_booking_id, p_actor_id, e #>> '{}');
  end loop;

  for e in select * from jsonb_array_elements(p_notifications) loop
    insert into public.notifications (user_id, booking_id, text)
    values ((e ->> 'user_id')::uuid, p_booking_id, e ->> 'text');
  end loop;

  if p_penalize is not null then
    update public.cleaner_profiles set penalties = penalties + 1 where user_id = p_penalize;
  end if;

  return b;
end $$;

revoke all on function public.apply_booking_transition from public, anon, authenticated;
grant execute on function public.apply_booking_transition to service_role;

-- Payment worker: atomically claim due instructions (safe with concurrent workers).
-- Payouts wait for staff (bank transfer batch) unless the provider pays out automatically.
create or replace function public.claim_payment_ops(p_limit int default 20, p_include_payouts boolean default false)
returns setof public.payment_ops
language sql security definer set search_path = public as $$
  update public.payment_ops o set attempts = attempts + 1, updated_at = now()
  where o.id in (
    select id from public.payment_ops
    where status = 'pending' and attempts < 8
      and (p_include_payouts or op <> 'payout')
      and (attempts = 0 or updated_at <= now() - make_interval(secs => least(3600, 15 * power(2, attempts))))
    order by created_at
    limit p_limit
    for update skip locked
  )
  returning o.*
$$;
revoke all on function public.claim_payment_ops from public, anon, authenticated;
grant execute on function public.claim_payment_ops to service_role;

-- ───────────── RLS ─────────────
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.cleaner_profiles enable row level security;
alter table public.properties enable row level security;
alter table public.property_access enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_tasks enable row level security;
alter table public.booking_photos enable row level security;
alter table public.booking_events enable row level security;
alter table public.booking_messages enable row level security;
alter table public.dispute_messages enable row level security;
alter table public.reviews enable row level security;
alter table public.payments enable row level security;
alter table public.payment_ops enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.notifications enable row level security;
alter table public.platform_settings enable row level security;
alter table public.audit_log enable row level security;

-- profiles: own row, staff, cleaners are publicly listable (marketplace), and booking counterparts
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_staff() or role = 'cleaner'
  or exists (select 1 from public.bookings b where (b.client_id = profiles.id and b.cleaner_id = auth.uid())
                                             or (b.cleaner_id = profiles.id and b.client_id = auth.uid()))
);
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- users may only edit harmless columns (role/suspended are staff-only, via the server)
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

create policy private_own on public.profile_private for select to authenticated using (user_id = auth.uid() or public.is_staff());
create policy private_update_own on public.profile_private for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.profile_private from authenticated;
grant update (phone, rut) on public.profile_private to authenticated;

create policy cleaner_profiles_select on public.cleaner_profiles for select to authenticated using (true);
create policy cleaner_profiles_update_own on public.cleaner_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.cleaner_profiles from authenticated;
grant update (comunas, equipment, bio, availability) on public.cleaner_profiles to authenticated;

-- properties: owners manage their own; cleaners see properties of bookings they can see (no address here)
create policy properties_owner on public.properties for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.my_role() = 'client');
create policy properties_select_related on public.properties for select to authenticated using (
  public.is_staff() or exists (select 1 from public.bookings b where b.property_id = properties.id and public.can_see_booking(b.id))
);

create policy access_owner on public.property_access for all to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.properties p where p.id = property_id and p.owner_id = auth.uid()));
create policy access_assigned_cleaner on public.property_access for select to authenticated using (
  public.is_staff() or exists (
    select 1 from public.bookings b
    where b.property_id = property_access.property_id and b.cleaner_id = auth.uid()
      and b.status in ('accepted', 'in_progress', 'submitted')
      and b.starts_at < now() + interval '48 hours'
  )
);

-- bookings and children: read-only through RLS
create policy bookings_select on public.bookings for select to authenticated using (public.can_see_booking(id));
create policy tasks_select on public.booking_tasks for select to authenticated using (public.can_see_booking(booking_id));
create policy photos_select on public.booking_photos for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff()))
);
create policy events_select on public.booking_events for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff()))
);
create policy messages_select on public.booking_messages for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff()))
);
create policy messages_insert on public.booking_messages for insert to authenticated with check (
  author_id = auth.uid() and exists (
    select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff())
      and b.status not in ('cancelled')
  )
);
create policy dispute_select on public.dispute_messages for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff()))
);
create policy reviews_select on public.reviews for select to authenticated using (true);

-- money: participants see their own booking's ledger; PSP details are staff-only
create policy ledger_select on public.ledger_entries for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.cleaner_id = auth.uid() or public.is_staff()))
);
create policy payments_staff on public.payments for select to authenticated using (public.is_staff());
create policy payment_ops_staff on public.payment_ops for select to authenticated using (public.is_staff());

create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy settings_read on public.platform_settings for select to authenticated using (true);
create policy audit_staff on public.audit_log for select to authenticated using (public.is_staff());

-- ───────────── storage (Supabase only) ─────────────
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('booking-photos', 'booking-photos', false)
      on conflict (id) do nothing;
    -- objects are uploaded by the server with signed upload URLs; reads use signed URLs
    -- generated server-side after checking access, so no direct client policies are needed.
  end if;
end $$;
