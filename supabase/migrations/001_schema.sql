-- CMGestion : schéma, rôles, RLS. Montants en centimes entiers.

create table public.accounts (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('partner','friend','pot','owner')),
  code text unique
);

create table public.rates (
  id bigint generated always as identity primary key,
  account_id text not null references public.accounts(id),
  rate numeric(4,3) not null check (rate >= 0 and rate <= 1),
  effective_from date not null,
  unique (account_id, effective_from)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  cm_order_no text unique,
  buyer text not null,
  date date not null,
  game text not null check (game in ('PCG','YGO','MTG')),
  article_count integer,
  price_cents integer not null,
  shipping_cents integer not null default 0,
  refund_cents integer not null default 0,
  shipper text not null check (shipper in ('raf','yoyo')),
  remark text,
  sync_status text not null default 'pending' check (sync_status in ('pending','ok','error')),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (date);

create table public.order_lines (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  qty integer not null,
  name text not null,
  unit_cents integer not null,
  account_id text references public.accounts(id),
  rate_override numeric(4,3)
);
create index on public.order_lines (order_id);

create table public.allocations (
  order_id uuid not null references public.orders(id) on delete cascade,
  account_id text not null references public.accounts(id),
  gross_cents integer not null,
  rate numeric(4,3) not null default 0,
  commission_cents integer not null default 0,
  net_cents integer not null,
  primary key (order_id, account_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  amount_cents integer not null,
  kind text not null check (kind in ('part','fdp','achat','ajustement')),
  account_id text references public.accounts(id),
  label text,
  sync_status text not null default 'pending' check (sync_status in ('pending','ok','error')),
  created_at timestamptz not null default now(),
  check (kind = 'achat' or account_id is not null)
);

create table public.cm_balance (
  id bigint generated always as identity primary key,
  amount_cents integer not null,
  noted_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('editor','reader')),
  display_name text
);

-- Rôle de l'utilisateur courant (security definer pour ne pas boucler sur la RLS de profiles).
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where user_id = auth.uid()
$$;

do $$
declare t text;
begin
  foreach t in array array['accounts','rates','orders','order_lines','allocations','payments','cm_balance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.my_role() is not null)', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.my_role() = ''editor'') with check (public.my_role() = ''editor'')', t || '_write', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy profiles_read on public.profiles for select to authenticated using (public.my_role() is not null);

-- Enregistre une commande, ses lignes et ses allocations en une transaction.
-- p_order.id absent → création ; présent → remplacement des lignes/allocations.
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
  insert into order_lines (order_id, qty, name, unit_cents, account_id, rate_override)
  select v_id, (l->>'qty')::int, l->>'name', (l->>'unit_cents')::int, l->>'account_id', (l->>'rate_override')::numeric
  from jsonb_array_elements(coalesce(p_lines,'[]')) l;
  insert into allocations (order_id, account_id, gross_cents, rate, commission_cents, net_cents)
  select v_id, a->>'account_id', (a->>'gross_cents')::int, coalesce((a->>'rate')::numeric,0),
         coalesce((a->>'commission_cents')::int,0), (a->>'net_cents')::int
  from jsonb_array_elements(p_allocations) a;
  return v_id;
end $$;
