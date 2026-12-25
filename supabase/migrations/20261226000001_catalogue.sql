-- The catalogue: perfumes, the shops' pages for them, their offers and prices.
-- Everyone signed in reads it; only the Edge Functions (service role) write.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create type public.offer_type as enum ('bottle', 'tester', 'gift_set', 'refill');

-- Text for searching: no accents, capitals, spaces or punctuation, so
-- "L'Interdit", "linterdit" and "l-interdit" are the same. Immutable because
-- the dictionary is named, which a generated column needs.
create function public.squash(value text) returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select regexp_replace(
    lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(value, ''))),
    '[^a-z0-9]', '', 'g')
$$;

create table public.shops (
  id text primary key,
  name text not null,
  -- Null until read by hand (docs/sources.md): unknown, never free.
  delivery_cents int check (delivery_cents >= 0),
  free_delivery_from_cents int check (free_delivery_from_cents >= 0),
  delivery_checked_on date
);
insert into public.shops (id, name) values
  ('primor', 'Primor'),
  ('pc', 'Perfumes & Companhia');

create table public.perfumes (
  id bigint generated always as identity primary key,
  brand text,
  name text not null,
  concentration text not null,
  match_key text not null,
  -- 'm' or 'w' where a shop says so: two perfumes may differ in nothing else.
  gender text not null default '' check (gender in ('', 'm', 'w')),
  info jsonb,
  info_checked_at timestamptz,
  search_key text not null generated always as
    (public.squash(coalesce(brand, '') || name || concentration)) stored,
  unique (match_key, concentration, gender)
);
create index perfumes_search_key on public.perfumes
  using gin (search_key extensions.gin_trgm_ops);

create table public.shop_products (
  id bigint generated always as identity primary key,
  shop_id text not null references public.shops (id),
  url text not null unique,
  title text not null,
  offer_type public.offer_type not null,
  perfume_id bigint not null references public.perfumes (id),
  last_listed_at timestamptz not null default now(),
  checked_at timestamptz,
  -- The page was read but not understood: its offers are the last known ones.
  needs_review boolean not null default false
);
create index shop_products_perfume on public.shop_products (perfume_id);

create table public.offers (
  id bigint generated always as identity primary key,
  shop_product_id bigint not null references public.shop_products (id),
  sku text not null,
  gtin text,
  size_ml int check (size_ml > 0),
  offer_type public.offer_type not null,
  -- What a gift set holds, when the page says it.
  contents text,
  price_cents int not null check (price_cents > 0),
  in_stock boolean not null,
  checked_at timestamptz not null,
  unique (shop_product_id, sku)
);
create index offers_gtin on public.offers (gtin);

create table public.price_points (
  id bigint generated always as identity primary key,
  offer_id bigint not null references public.offers (id),
  price_cents int not null,
  in_stock boolean not null,
  observed_at timestamptz not null
);
create index price_points_offer on public.price_points (offer_id, observed_at);

create function public.record_price_point() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or (new.price_cents, new.in_stock) is distinct from (old.price_cents, old.in_stock) then
    insert into public.price_points (offer_id, price_cents, in_stock, observed_at)
      values (new.id, new.price_cents, new.in_stock, new.checked_at);
  end if;
  return null;
end $$;
create trigger offers_price_point after insert or update on public.offers
  for each row execute function public.record_price_point();

-- The offers as shown. A size we could not read leaves an offer out, except a
-- gift set, which is shown as "size not stated".
create view public.perfume_offers with (security_invoker = true) as
select o.id as offer_id, p.perfume_id, p.shop_id, s.name as shop_name, p.url, p.title,
  o.gtin, o.size_ml, o.offer_type, o.price_cents, d.delivery_cents,
  o.price_cents + d.delivery_cents as total_cents,
  o.contents, o.in_stock, o.checked_at
from public.offers o
join public.shop_products p on p.id = o.shop_product_id
join public.shops s on s.id = p.shop_id
cross join lateral (
  select case when o.price_cents >= s.free_delivery_from_cents then 0
    else s.delivery_cents end as delivery_cents
) d
where o.size_ml is not null or o.offer_type = 'gift_set';

-- Every word must be there. Shops shorten brands ("Rabanne", "Armani") and
-- people shorten concentrations.
create function public.search_perfumes(q text, max int default 30)
returns table (id bigint, brand text, name text, gender text, concentration text, lowest_cents int)
language sql stable
set search_path = ''
as $$
  with written as (
    select public.squash(w) as word
    from regexp_split_to_table(coalesce(q, ''), '\s+') w
  ), words as (
    select case when word = 'one' and exists (select from written where word = 'million') then '1'
      else case word when 'edp' then 'eaudeparfum' when 'edt' then 'eaudetoilette'
      when 'edc' then 'eaudecologne' else word end end as word
    from written
    where word not in ('', 'and')
      and not (word = 'paco' and exists (select from written where word = 'rabanne'))
      and not (word in ('giorgio', 'emporio') and exists (select from written where word = 'armani'))
  )
  select p.id, p.brand, p.name, p.gender, p.concentration,
    (select min(coalesce(o.total_cents, o.price_cents))
     from public.perfume_offers o where o.perfume_id = p.id and o.in_stock)
  from public.perfumes p
  where exists (select from words)
    and not exists (select from words where p.search_key not like '%' || word || '%')
  order by extensions.similarity(p.search_key, public.squash(q)) desc, p.name, p.id
  limit least(greatest(max, 1), 100)
$$;

-- The lowest price seen in stock, without delivery (its cost is not in the
-- history), per size and type; offer_type null is the lowest of that size.
create function public.perfume_lowest(perfume bigint)
returns table (size_ml int, offer_type public.offer_type, lowest_cents int, observed_at timestamptz)
language sql stable
set search_path = ''
as $$
  with points as (
    select o.size_ml, o.offer_type, h.price_cents, h.observed_at
    from public.perfume_offers o
    join public.price_points h on h.offer_id = o.offer_id
    where o.perfume_id = perfume and h.in_stock
  ), both_ways as (
    select * from points
    union all
    select size_ml, null, price_cents, observed_at from points
  )
  select distinct on (b.size_ml, b.offer_type)
    b.size_ml, b.offer_type, b.price_cents, b.observed_at
  from both_ways b
  order by b.size_ml, b.offer_type, b.price_cents, b.observed_at
$$;

alter table public.shops enable row level security;
alter table public.perfumes enable row level security;
alter table public.shop_products enable row level security;
alter table public.offers enable row level security;
alter table public.price_points enable row level security;
create policy "signed-in users read" on public.shops for select to authenticated using (true);
create policy "signed-in users read" on public.perfumes for select to authenticated using (true);
create policy "signed-in users read" on public.shop_products for select to authenticated using (true);
create policy "signed-in users read" on public.offers for select to authenticated using (true);
create policy "signed-in users read" on public.price_points for select to authenticated using (true);

-- Supabase grants everything by default: take it back, now and for later objects.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant select on public.shops, public.perfumes, public.shop_products, public.offers,
  public.price_points, public.perfume_offers to authenticated;
grant execute on function public.squash(text), public.search_perfumes(text, int),
  public.perfume_lowest(bigint) to authenticated, service_role;
