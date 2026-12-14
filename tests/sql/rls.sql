-- Vérification RLS : à lancer après migration + seed. Chaque bloc affiche OK ou lève une erreur.
-- Crée deux utilisateurs de test, joue les rôles via request.jwt.claims, puis nettoie.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1','editor@test.local'),
  ('00000000-0000-0000-0000-0000000000b1','reader@test.local');
insert into public.profiles values
  ('00000000-0000-0000-0000-0000000000e1','editor','E'),
  ('00000000-0000-0000-0000-0000000000b1','reader','R');

set local role authenticated;

-- lecteur : insertion refusée
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  insert into public.orders (buyer,date,game,price_cents,shipper) values ('x','2026-01-01','PCG',100,'raf');
  raise exception 'ECHEC : le lecteur a pu écrire';
exception when insufficient_privilege then raise notice 'OK lecteur refusé';
end $$;
do $$ begin
  if (select count(*) from public.accounts) = 0 then raise exception 'ECHEC : le lecteur ne voit rien'; end if;
  raise notice 'OK lecteur lit';
end $$;

-- éditeur : insertion OK, doublon de n° refusé
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select public.save_order('{"cm_order_no":"T1","buyer":"x","date":"2026-01-01","game":"YGO","price_cents":500,"shipping_cents":100,"shipper":"raf"}',
  '[]', '[{"account_id":"cagnotte","gross_cents":400,"net_cents":400}]');
do $$ begin
  perform public.save_order('{"cm_order_no":"T1","buyer":"x","date":"2026-01-01","game":"YGO","price_cents":500,"shipper":"raf"}',
    '[]', '[{"account_id":"cagnotte","gross_cents":400,"net_cents":400}]');
  raise exception 'ECHEC : doublon accepté';
exception when unique_violation then raise notice 'OK doublon refusé';
end $$;
rollback;
