-- Comptes et taux actuels (repris de l'onglet Virements), au 2024-12-01.
insert into public.accounts (id, name, kind, code) values
  ('raf','Raf','partner','rb'), ('yoyo','Yoyo','partner',null),
  ('commun','Commun R+Y','pot','ry'), ('cagnotte','Cagnotte R+Y','pot',null),
  ('rv','RV','pot','rv'), ('lolo','Lolo','friend','lb'), ('vico','Vico','friend','v'),
  ('coco','Coco','friend','co'), ('orel','Orel','friend','oa'), ('macron','Macron','friend','ma'),
  ('ju','Ju','friend','ju'), ('vb','VB','owner',null)
on conflict (id) do nothing;

insert into public.rates (account_id, rate, effective_from) values
  ('coco',0.20,'2024-12-01'), ('macron',0.20,'2024-12-01'), ('orel',0.15,'2024-12-01'),
  ('vico',0.15,'2024-12-01'), ('ju',0.15,'2024-12-01'), ('vb',0.15,'2024-12-01'),
  ('lolo',0.05,'2024-12-01'), ('raf',0.15,'2024-12-01'), ('yoyo',0.15,'2024-12-01')
on conflict do nothing;
