-- Cleaner vetting steps, damage outcomes on incident reports, one account per
-- RUT and a block list for people removed for theft. Only adds columns, tables
-- and constraints: code already in production keeps working before deploy.

-- ───────── vetting steps ─────────
-- Naki keeps only the result and the date of each check, never the documents
-- themselves (see docs/verificacion-y-danos.md). Written only by staff through
-- the server: these columns are not in the column grants of
-- 20261130000002_security.sql.
alter table public.cleaner_profiles
  add column background_checked_at date,
  add column minors_registry_checked boolean not null default false,
  add column references_checked boolean not null default false,
  add column training_passed_at timestamptz;

-- ───────── damage outcomes ─────────
alter table public.incident_reports drop constraint incident_reports_kind_check;
alter table public.incident_reports add constraint incident_reports_kind_check
  check (kind in ('accidental_damage', 'property_damage', 'missing_item', 'safety', 'other'));

alter table public.incident_reports
  add column outcome text check (outcome in ('accident', 'hidden_damage', 'pre_existing', 'theft', 'intentional', 'not_proven', 'false_claim', 'other')),
  add column compensation_clp int check (compensation_clp between 0 and 50000000),
  add column compensation_by text check (compensation_by in ('naki_guarantee', 'insurance', 'cleaner_agreement')),
  add constraint incident_reports_compensation_check check ((compensation_clp is null or compensation_clp = 0) = (compensation_by is null));

-- ───────── one account per RUT ─────────
create unique index profile_private_rut_unique on public.profile_private (upper(rut)) where rut is not null;

-- People removed for a proven theft or intentional damage. Only a hash of the
-- RUT is kept, so the list itself does not reveal who is on it.
create table public.banned_identities (
  rut_hash text primary key,
  reason text not null check (reason in ('theft', 'intentional')),
  incident_id bigint references public.incident_reports (id) on delete set null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.banned_identities enable row level security;
revoke all on public.banned_identities from anon, authenticated;

create or replace function public.rut_hash(p_rut text) returns text
  language sql immutable set search_path = ''
  as $$ select encode(sha256(convert_to(upper(replace(p_rut, '.', '')), 'UTF8')), 'hex') $$;

create or replace function public.reject_banned_rut() returns trigger
  language plpgsql security definer set search_path = public
  as $$
begin
  if new.rut is not null and exists (select 1 from public.banned_identities where rut_hash = public.rut_hash(new.rut)) then
    raise exception 'rut_blocked' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger profile_private_reject_banned_rut
  before insert or update of rut on public.profile_private
  for each row execute function public.reject_banned_rut();

revoke execute on function public.rut_hash(text) from anon;
revoke execute on function public.reject_banned_rut() from anon, authenticated;
