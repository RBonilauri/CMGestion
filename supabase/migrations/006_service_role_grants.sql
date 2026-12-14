-- Droits minimaux de l'Edge Function sheets-sync (rôle service_role).
grant select on public.app_config, public.accounts, public.orders, public.allocations, public.payments to service_role;
grant update (sync_status) on public.orders, public.payments to service_role;
grant insert on public.sync_failures to service_role;
