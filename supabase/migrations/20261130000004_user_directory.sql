-- The server (service role) needs users' emails, but Supabase does not grant it
-- access to auth.users. Expose only id + email through a view owned by postgres.
create view public.user_directory with (security_invoker = false) as
  select id, email from auth.users;
revoke all on public.user_directory from public, anon, authenticated;
grant select on public.user_directory to service_role;
