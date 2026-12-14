-- Commandes mixtes (PCG + YGO / MTG dans une même vente) : le jeu de chaque carte.
alter table public.order_lines add column if not exists game text check (game in ('PCG','YGO','MTG'));

create or replace function public.save_order(p_order jsonb, p_lines jsonb, p_allocations jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid := coalesce((p_order->>'id')::uuid, gen_random_uuid());
begin
  if public.my_role() is distinct from 'editor' then raise exception 'lecture seule'; end if;
  insert into orders (id, cm_order_no, buyer, date, game, article_count, price_cents, shipping_cents, refund_cents, shipper, remark, sync_status)
  values (v_id, nullif(p_order->>'cm_order_no',''), p_order->>'buyer', (p_order->>'date')::date, p_order->>'game',
          (p_order->>'article_count')::int, (p_order->>'price_cents')::int, coalesce((p_order->>'shipping_cents')::int,0),
          coalesce((p_order->>'refund_cents')::int,0), p_order->>'shipper', p_order->>'remark', 'pending')
  on conflict (id) do update set cm_order_no = excluded.cm_order_no, buyer = excluded.buyer, date = excluded.date,
    game = excluded.game, article_count = excluded.article_count, price_cents = excluded.price_cents,
    shipping_cents = excluded.shipping_cents, refund_cents = excluded.refund_cents, shipper = excluded.shipper,
    remark = excluded.remark, sync_status = 'pending', updated_at = clock_timestamp();
  delete from order_lines where order_id = v_id;
  delete from allocations where order_id = v_id;
  insert into order_lines (order_id, qty, name, unit_cents, account_id, rate_override, game)
  select v_id, (l->>'qty')::int, l->>'name', (l->>'unit_cents')::int, l->>'account_id', (l->>'rate_override')::numeric, nullif(l->>'game','')
  from jsonb_array_elements(coalesce(p_lines,'[]')) l;
  insert into allocations (order_id, account_id, gross_cents, rate, commission_cents, net_cents)
  select v_id, a->>'account_id', (a->>'gross_cents')::int, coalesce((a->>'rate')::numeric,0),
         coalesce((a->>'commission_cents')::int,0), (a->>'net_cents')::int
  from jsonb_array_elements(p_allocations) a;
  return v_id;
end $$;
revoke execute on function public.save_order(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_order(jsonb, jsonb, jsonb) to authenticated;
grant select on public.order_lines to service_role;
