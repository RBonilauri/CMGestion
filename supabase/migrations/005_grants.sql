-- Les nouveaux projets Supabase n'accordent plus rien par défaut : droits explicites, la RLS filtre ensuite.
-- (TRUNCATE retiré : il contournerait la RLS.)
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on public.accounts, public.rates, public.orders, public.order_lines,
  public.allocations, public.payments, public.cm_balance to authenticated;
grant select on public.profiles, public.sync_failures to authenticated;
grant usage on schema public to authenticated;
