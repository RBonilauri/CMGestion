-- Synchro Google Sheets : chaque ajout / modification / suppression sur orders et payments
-- appelle l'Edge Function sheets-sync (pg_net, asynchrone, envoyé après le commit).
create extension if not exists pg_net;

alter table public.payments add column if not exists updated_at timestamptz not null default now();

-- Paramètres privés (aucune policy : invisible pour les clients).
create table if not exists public.app_config (key text primary key, value text not null);
alter table public.app_config enable row level security;
-- À remplir une fois :
-- insert into public.app_config values ('sync_url','https://<ref>.supabase.co/functions/v1/sheets-sync'), ('sync_secret','<secret>');

create or replace function public.notify_sheets() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text; v_id uuid;
begin
  -- Ignore les mises à jour qui ne touchent que sync_status (évite la boucle).
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'sync_status') = (to_jsonb(new) - 'sync_status') then
    return new;
  end if;
  select value into v_url from app_config where key = 'sync_url';
  select value into v_secret from app_config where key = 'sync_secret';
  if v_url is null then return coalesce(new, old); end if;
  v_id := case when tg_op = 'DELETE' then old.id else new.id end;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('content-type','application/json','x-sync-secret', v_secret),
    body := jsonb_build_object('table', tg_table_name, 'op', tg_op, 'id', v_id)
  );
  return coalesce(new, old);
end $$;

create trigger orders_sheets after insert or update or delete on public.orders
  for each row execute function public.notify_sheets();
create trigger payments_sheets after insert or update or delete on public.payments
  for each row execute function public.notify_sheets();

-- « Renvoyer » depuis l'app : force un nouvel appel.
create or replace function public.resync(p_table text, p_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if public.my_role() is distinct from 'editor' then raise exception 'lecture seule'; end if;
  if p_table = 'orders' then update orders set sync_status = 'pending', updated_at = clock_timestamp() where id = p_id;
  elsif p_table = 'payments' then update payments set sync_status = 'pending', updated_at = clock_timestamp() where id = p_id;
  end if;
end $$;
