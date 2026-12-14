-- Parrainages : to_account touche rate × part brute de from_account, pris sur la commission (la cagnotte
-- reçoit moins) ou sur la part nette de from_account. Daté comme les taux.
create table public.referrals (
  id bigint generated always as identity primary key,
  from_account text not null references public.accounts(id),
  to_account text not null references public.accounts(id),
  rate numeric(4,3) not null check (rate >= 0 and rate <= 1),
  source text not null check (source in ('commission','net')),
  effective_from date not null,
  unique (from_account, to_account, effective_from)
);
alter table public.referrals enable row level security;
create policy referrals_read on public.referrals for select to authenticated using (public.my_role() is not null);
create policy referrals_write on public.referrals for all to authenticated using (public.my_role() = 'editor') with check (public.my_role() = 'editor');
grant select, insert, update, delete on public.referrals to authenticated;

