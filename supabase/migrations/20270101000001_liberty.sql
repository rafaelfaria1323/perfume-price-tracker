-- A sixth shop: niche houses the others lack (docs/sources.md). Delivery to
-- Portugal as its product pages say it: 8.45 € up to 249.99 €, none at 259.99 €.
insert into public.shops (id, name, delivery_cents, free_delivery_from_cents, delivery_checked_on)
  values ('liberty', 'Liberty Niche Boutique', 845, 25000, '2026-12-26');
insert into public.fetch_state (source) values ('liberty');

-- About a hundred pages, 12 a run: two hours, so that a slow day still ends it.
select cron.schedule('list-liberty', '*/5 3-4 * * 4', $$select public.ask_list('liberty')$$);

-- Most of what it sells it orders only once it is bought. That can be bought,
-- so it counts as in stock, but whoever sees its price must see this too.
alter table public.offers add column pre_order boolean not null default false;
comment on column public.offers.pre_order is
  'The shop orders it only once it is bought: it takes weeks to arrive.';

-- From here on, everything that shows a price says it as well, and at one price
-- what the shop has comes first; the rest is as it was.
create or replace view public.perfume_offers with (security_invoker = true) as
select o.id as offer_id, p.perfume_id, p.shop_id, s.name as shop_name, p.url, p.title,
  o.gtin, o.size_ml, o.offer_type, o.price_cents, d.delivery_cents,
  o.price_cents + d.delivery_cents as total_cents,
  o.contents, o.in_stock, o.checked_at, o.pre_order
from public.offers o
join public.shop_products p on p.id = o.shop_product_id
join public.shops s on s.id = p.shop_id
cross join lateral (
  select case when o.price_cents >= s.free_delivery_from_cents then 0
    else s.delivery_cents end as delivery_cents
) d
where o.size_ml is not null or o.offer_type = 'gift_set';

create or replace function public.save_page(
  product bigint, page_offers jsonb, complete boolean, page_brand text, page_name text
) returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  read_at timestamptz := clock_timestamp();
  mine bigint;
  twin bigint;
begin
  -- Two shops of one perfume are saved at the same time: one after the other.
  perform pg_advisory_xact_lock(1);

  insert into public.offers as o
      (shop_product_id, sku, gtin, size_ml, offer_type, contents, price_cents, in_stock, pre_order, checked_at)
    select product, n.sku, n.gtin, n.size_ml, n.offer_type, n.contents, n.price_cents, n.in_stock,
      coalesce(n.pre_order, false), read_at
    from jsonb_to_recordset(page_offers) as n(
      sku text, gtin text, size_ml int, offer_type public.offer_type, contents text,
      price_cents int, in_stock boolean, pre_order boolean)
    on conflict (shop_product_id, sku) do update set
      gtin = coalesce(excluded.gtin, o.gtin),
      size_ml = coalesce(excluded.size_ml, o.size_ml),
      contents = case when o.offer_type = excluded.offer_type and o.contents <> 'no cap'
        then coalesce(excluded.contents, o.contents) else excluded.contents end,
      offer_type = excluded.offer_type,
      price_cents = excluded.price_cents,
      in_stock = excluded.in_stock,
      pre_order = excluded.pre_order,
      checked_at = excluded.checked_at;

  -- Read in part, it has the same 6 hours: most of it was read just now.
  update public.shop_products set retry_at = read_at + interval '6 hours', failed = not complete
    where id = product;
  if complete then
    update public.offers set in_stock = false, checked_at = read_at
      where shop_product_id = product and checked_at < read_at;
    update public.shop_products set checked_at = read_at,
        needs_review = exists (
          select from public.offers o where o.shop_product_id = product
            and o.in_stock and o.size_ml is null and o.offer_type <> 'gift_set')
      where id = product;
  end if;

  select perfume_id into strict mine from public.shop_products where id = product;
  update public.perfumes set brand = page_brand, name = page_name
    where id = mine and brand is null and page_brand <> '' and page_name <> '';

  for twin in
    select distinct s.perfume_id
    from public.offers o
    join public.offers same on same.gtin = o.gtin
    join public.shop_products s on s.id = same.shop_product_id
    join public.perfumes theirs on theirs.id = s.perfume_id
    join public.perfumes ours on ours.id = mine
    where o.shop_product_id = product and s.perfume_id <> mine
      and theirs.concentration = ours.concentration
      and (theirs.gender = ours.gender or '' in (theirs.gender, ours.gender))
      and (public.squash(theirs.brand) like '%' || public.squash(ours.brand)
        or public.squash(ours.brand) like '%' || public.squash(theirs.brand))
  loop
    perform public.merge_perfumes(least(mine, twin), greatest(mine, twin));
    mine := least(mine, twin);
  end loop;
  return mine;
end $$;

drop function public.search_perfumes(text, int);
create function public.search_perfumes(q text, max int default 30)
returns table (id bigint, brand text, name text, gender text, concentration text,
  lowest_cents int, lowest_type public.offer_type, lowest_size_ml int, lowest_delivery_known boolean,
  lowest_checked_at timestamptz, lowest_pre_order boolean)
language sql stable
set search_path = ''
as $$
  with written as (
    select public.squash(w) as word
    from regexp_split_to_table(coalesce(q, ''), '\s+') w
  ), words as (
    select case when word = 'one' and exists (select from written where word = 'million') then '1'
      when word = 'st' and exists (select from written where word = 'laurent') then 'saint'
      else case word when 'edp' then 'eaudeparfum' when 'edt' then 'eaudetoilette'
      when 'edc' then 'eaudecologne' when 'bulgari' then 'bvlgari' else word end end as word
    from written
    where word not in ('', 'and')
      and not (word = 'paco' and exists (select from written where word = 'rabanne'))
      and not (word in ('giorgio', 'emporio') and exists (select from written where word = 'armani'))
      and not (word = 'thierry' and exists (select from written where word = 'mugler'))
  )
  select p.id, p.brand, p.name, p.gender, p.concentration,
    l.cents, l.offer_type, l.size_ml, l.delivery_known, l.checked_at, l.pre_order
  from public.perfumes p
  left join lateral (
    select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
      o.total_cents is not null as delivery_known, o.checked_at, o.pre_order
    from public.perfume_offers o
    where o.perfume_id = p.id and o.in_stock
    order by 1, o.total_cents is null, o.pre_order, o.offer_id
    limit 1
  ) l on true
  where exists (select from words)
    and not exists (select from words where p.search_key not like '%' || word || '%')
  order by extensions.similarity(p.search_key, public.squash(q)) desc, p.name, p.id
  limit least(greatest(max, 1), 100)
$$;
revoke all on function public.search_perfumes(text, int) from public, anon, authenticated;
grant execute on function public.search_perfumes(text, int) to authenticated, service_role;

create or replace view public.my_follows with (security_invoker = true) as
select f.perfume_id, p.brand, p.name, p.gender, p.concentration,
  f.size_ml, f.target_cents, f.types, f.created_at,
  l.cents as lowest_cents, l.offer_type as lowest_type, l.size_ml as lowest_size_ml,
  l.delivery_known as lowest_delivery_known, l.checked_at as lowest_checked_at,
  l.pre_order as lowest_pre_order
from public.follows f
join public.perfumes p on p.id = f.perfume_id
left join lateral (
  select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
    o.total_cents is not null as delivery_known, o.checked_at, o.pre_order
  from public.perfume_offers o
  where o.perfume_id = f.perfume_id and o.in_stock and o.offer_type = any (f.types)
    and (f.size_ml is null or o.size_ml = f.size_ml)
  order by 1, o.total_cents is null, o.pre_order, o.offer_id
  limit 1
) l on true;

create or replace view public.my_alerts with (security_invoker = true) as
select a.id, o.perfume_id, p.brand, p.name, p.gender, p.concentration, o.shop_name, o.offer_type, o.size_ml,
  a.total_cents, a.delivery_known, a.created_at, a.read_at, o.pre_order
from public.alerts a
join public.perfume_offers o on o.offer_id = a.offer_id
join public.perfumes p on p.id = o.perfume_id;

create or replace function public.make_alerts() returns int
language sql security definer
set search_path = ''
as $$
  with found as (
    select distinct on (f.user_id, f.perfume_id, o.offer_type)
      f.user_id, f.target_cents, o.offer_id, c.cents, o.total_cents is not null as delivery_known
    from public.follows f
    join public.perfume_offers o on o.perfume_id = f.perfume_id
    cross join lateral (select coalesce(o.total_cents, o.price_cents) as cents) c
    where o.in_stock and o.checked_at > now() - interval '1 day'
      and o.offer_type = any (f.types)
      and (f.size_ml is null or o.size_ml = f.size_ml)
      and c.cents <= f.target_cents
    order by f.user_id, f.perfume_id, o.offer_type, c.cents, o.total_cents is null, o.pre_order, o.offer_id
  ), made as (
    insert into public.alerts (user_id, offer_id, total_cents, delivery_known)
      select n.user_id, n.offer_id, n.cents, n.delivery_known from found n
      where not exists (
        select from public.alerts a
        where a.user_id = n.user_id and a.offer_id = n.offer_id and a.total_cents <= n.cents
          and not exists (
            select from public.price_points h
            join public.offers o on o.id = h.offer_id
            join public.shop_products p on p.id = o.shop_product_id
            join public.shops s on s.id = p.shop_id
            where h.offer_id = a.offer_id and h.observed_at > a.created_at
              and (not h.in_stock or n.target_cents < h.price_cents
                + case when h.price_cents >= s.free_delivery_from_cents then 0
                  else coalesce(s.delivery_cents, 0) end)))
      returning 1
  )
  select count(*)::int from made
$$;

drop function public.pending_pushes();
create function public.pending_pushes()
returns table (alert bigint, perfume bigint, brand text, name text, gender text, concentration text,
  offer_type public.offer_type,
  size_ml int, shop text, total_cents int, delivery_known boolean,
  endpoint text, p256dh text, auth text, language text, app text, pre_order boolean)
language sql stable security definer
set search_path = ''
as $$
  select a.id, o.perfume_id, p.brand, p.name, p.gender, p.concentration, o.offer_type, o.size_ml, o.shop_name,
    a.total_cents, a.delivery_known, d.endpoint, d.p256dh, d.auth, d.language, d.app, o.pre_order
  from public.alerts a
  join public.perfume_offers o on o.offer_id = a.offer_id
  join public.perfumes p on p.id = o.perfume_id
  join public.push_devices d on d.user_id = a.user_id
  where a.pushed_at is null and a.created_at > now() - interval '1 day'
    and o.in_stock and coalesce(o.total_cents, o.price_cents) <= a.total_cents
  order by a.id, d.created_at
$$;
revoke all on function public.pending_pushes() from public, anon, authenticated;
grant execute on function public.pending_pushes() to service_role;
