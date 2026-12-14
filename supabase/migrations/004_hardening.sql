-- Durcissement (conseiller de sécurité Supabase) : pg_net hors de public, fonctions non appelables par anon.
drop extension if exists pg_net;
create schema if not exists extensions;
create extension pg_net with schema extensions;
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.notify_sheets() from public, anon, authenticated;
revoke execute on function public.resend_failure(bigint) from public, anon;
revoke execute on function public.save_order(jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.resync(text, uuid) from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.resend_failure(bigint) to authenticated;
grant execute on function public.save_order(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.resync(text, uuid) to authenticated;
