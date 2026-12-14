-- Les triggers appellent sheets-sync pour ajout / modif / suppression, pas pour un simple changement de sync_status.
begin;
insert into public.app_config values ('sync_url','http://fn'),('sync_secret','s');
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1');
insert into public.profiles values ('00000000-0000-0000-0000-0000000000e1','editor','E');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
do $$
declare v uuid; p uuid; n int;
begin
  v := public.save_order('{"buyer":"x","date":"2026-01-01","game":"YGO","price_cents":500,"shipper":"raf"}','[]','[{"account_id":"cagnotte","gross_cents":500,"net_cents":500}]');
  select count(*) into n from net.calls; if n <> 1 then raise exception 'ECHEC insert: % appels', n; end if;
  update public.orders set sync_status = 'ok' where id = v;
  select count(*) into n from net.calls; if n <> 1 then raise exception 'ECHEC boucle sync_status: % appels', n; end if;
  perform public.save_order(jsonb_build_object('id',v,'buyer','y','date','2026-01-01','game','YGO','price_cents',500,'shipper','raf'),'[]','[{"account_id":"cagnotte","gross_cents":500,"net_cents":500}]');
  select count(*) into n from net.calls; if n <> 2 then raise exception 'ECHEC update: % appels', n; end if;
  perform public.resync('orders', v);
  select count(*) into n from net.calls; if n <> 3 then raise exception 'ECHEC resync: % appels', n; end if;
  insert into public.payments (date, amount_cents, kind, account_id) values ('2026-01-02', 100, 'part', 'vico') returning id into p;
  perform public.resync('payments', p);
  delete from public.orders where id = v;
  select count(*) into n from net.calls; if n <> 6 then raise exception 'ECHEC paiement/suppression: % appels', n; end if;
  if (select body->>'op' from net.calls order by id desc limit 1) <> 'DELETE' then raise exception 'ECHEC op'; end if;
  raise notice 'OK synchro : 6 appels attendus';
end $$;
rollback;
