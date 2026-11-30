-- Photo bytes stored in Postgres (STORAGE_MODE=db). Simple and portable for the demo;
-- production can switch to Supabase Storage (STORAGE_MODE=supabase).
create table public.photo_blobs (
  storage_path text primary key,
  content_type text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
alter table public.photo_blobs enable row level security;
-- no policies: only the server (service role) reads/writes; access is checked against booking_photos RLS
revoke all on public.photo_blobs from anon, authenticated;
