-- Brillo · reliability index (replaces automatic "penalties") and offices
--
-- Cleaners are independent: Brillo does not fine or automatically suspend them.
-- Late cancellations and no-shows are recorded as incidents; support can excuse
-- them (force majeure). Clients see a reliability percentage when choosing a cleaner.

-- ───────────── incidents ─────────────
create table public.cleaner_incidents (
  id bigint generated always as identity primary key,
  cleaner_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  kind text not null check (kind in ('late_cancel', 'no_show')),
  excused boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index on public.cleaner_incidents (cleaner_id, created_at desc);
alter table public.cleaner_incidents enable row level security;
create policy incidents_select on public.cleaner_incidents for select to authenticated
  using (cleaner_id = auth.uid() or public.is_staff());
revoke insert, update, delete on public.cleaner_incidents from anon, authenticated;

-- share of commitments kept; null until the cleaner has history
alter table public.cleaner_profiles add column reliability_pct int check (reliability_pct between 0 and 100);
alter table public.cleaner_profiles drop column penalties;

create or replace function public.refresh_reliability(p_cleaner uuid) returns void
language sql security definer set search_path = public as $$
  update public.cleaner_profiles c set
    reliability_pct = case when c.jobs_completed + i.n = 0 then null
                           else round(100.0 * c.jobs_completed / (c.jobs_completed + i.n))::int end,
    updated_at = now()
  from (select count(*)::int n from public.cleaner_incidents where cleaner_id = p_cleaner and not excused) i
  where c.user_id = p_cleaner
$$;
revoke all on function public.refresh_reliability from public, anon, authenticated;

create or replace function public.incidents_refresh_reliability() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_reliability(coalesce(new.cleaner_id, old.cleaner_id));
  return null;
end $$;
create trigger cleaner_incidents_refresh after insert or update or delete on public.cleaner_incidents
  for each row execute function public.incidents_refresh_reliability();

create or replace function public.count_completed_job() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status <> 'completed' and new.cleaner_id is not null then
    update public.cleaner_profiles set jobs_completed = jobs_completed + 1 where user_id = new.cleaner_id;
    perform public.refresh_reliability(new.cleaner_id);
  end if;
  return new;
end $$;

-- backfill for existing cleaners
select public.refresh_reliability(user_id) from public.cleaner_profiles;

-- ───────────── transition function: incidents instead of penalties ─────────────
drop function public.apply_booking_transition(uuid, int, uuid, jsonb, jsonb, jsonb, jsonb, jsonb, uuid);

create or replace function public.apply_booking_transition(
  p_booking_id uuid,
  p_expected_version int,
  p_actor_id uuid,
  p_patch jsonb,
  p_ledger jsonb default '[]',
  p_payment_ops jsonb default '[]',
  p_events jsonb default '[]',
  p_notifications jsonb default '[]',
  p_incident jsonb default null      -- {cleaner_id, kind}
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

  if p_incident is not null and p_incident <> 'null'::jsonb then
    insert into public.cleaner_incidents (cleaner_id, booking_id, kind)
    values ((p_incident ->> 'cleaner_id')::uuid, p_booking_id, p_incident ->> 'kind');
  end if;

  return b;
end $$;

revoke all on function public.apply_booking_transition from public, anon, authenticated;
grant execute on function public.apply_booking_transition to service_role;

-- ───────────── offices ─────────────
alter table public.properties drop constraint properties_usage_check;
alter table public.properties add constraint properties_usage_check check (usage in ('short_rental', 'home', 'office'));
