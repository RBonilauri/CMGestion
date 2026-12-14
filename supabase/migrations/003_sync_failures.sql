-- Échecs de synchro qui ne peuvent pas être notés sur la ligne (suppressions) + délai pg_net de 30 s.

create table public.sync_failures (
  id bigint generated always as identity primary key,
  table_name text not null check (table_name in ('orders','payments')),
  record_id uuid not null,
  op text not null,
  error text,
  failed_at timestamptz not null default now()
);
alter table public.sync_failures enable row level security;
create policy sync_failures_read on public.sync_failures for select to authenticated using (public.my_role() is not null);

-- Appel de l'Edge Function, partagé par le trigger et le renvoi.
create or replace function public.call_sheets_sync(p_table text, p_op text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url from app_config where key = 'sync_url';
  select value into v_secret from app_config where key = 'sync_secret';
  if v_url is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('content-type','application/json','x-sync-secret', v_secret),
    body := jsonb_build_object('table', p_table, 'op', p_op, 'id', p_id),
    timeout_milliseconds := 30000
  );
end $$;
revoke execute on function public.call_sheets_sync(text, text, uuid) from public, anon, authenticated;

create or replace function public.notify_sheets() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'sync_status') = (to_jsonb(new) - 'sync_status') then
    return new;
  end if;
  perform public.call_sheets_sync(tg_table_name, tg_op, case when tg_op = 'DELETE' then old.id else new.id end);
  return coalesce(new, old);
end $$;

-- « Renvoyer » un échec de suppression depuis l'app.
create or replace function public.resend_failure(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare f sync_failures;
begin
  if public.my_role() is distinct from 'editor' then raise exception 'lecture seule'; end if;
  delete from sync_failures where id = p_id returning * into f;
  if f.id is not null then perform public.call_sheets_sync(f.table_name, f.op, f.record_id); end if;
end $$;
