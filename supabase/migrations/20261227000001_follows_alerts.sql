-- Following a perfume, alerts when it gets cheap, and how its price moved.

create table public.follows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  perfume_id bigint not null references public.perfumes (id),
  -- Null: any size.
  size_ml int check (size_ml > 0),
  -- Delivery included. Null: followed, but nothing to be told.
  target_cents int check (target_cents > 0),
  types public.offer_type[] not null default enum_range(null::public.offer_type)
    check (cardinality(types) > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, perfume_id)
);
create index follows_perfume on public.follows (perfume_id);

create table public.alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  offer_id bigint not null references public.offers (id),
  -- Without delivery when that is not known.
  total_cents int not null,
  delivery_known boolean not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
create index alerts_user on public.alerts (user_id, created_at desc);
create index alerts_offer on public.alerts (offer_id);

alter table public.follows enable row level security;
alter table public.alerts enable row level security;
create policy "their own" on public.follows for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "their own" on public.alerts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mark their own read" on public.alerts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.follows to authenticated;
grant select, update (read_at) on public.alerts to authenticated;

-- For each follow, the cheapest offer of each type it asked for, when it is at
-- or below the target and was seen in the last day. The same offer is told
-- again only when it is cheaper still, or was sold out or above the target
-- since.
create function public.make_alerts() returns int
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
    order by f.user_id, f.perfume_id, o.offer_type, c.cents, o.total_cents is null, o.offer_id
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

-- What the app lists. The lowest price is of the size and types followed.
create view public.my_follows with (security_invoker = true) as
select f.perfume_id, p.brand, p.name, p.gender, p.concentration,
  f.size_ml, f.target_cents, f.types, f.created_at,
  l.cents as lowest_cents, l.offer_type as lowest_type, l.size_ml as lowest_size_ml,
  l.delivery_known as lowest_delivery_known, l.checked_at as lowest_checked_at
from public.follows f
join public.perfumes p on p.id = f.perfume_id
left join lateral (
  select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
    o.total_cents is not null as delivery_known, o.checked_at
  from public.perfume_offers o
  where o.perfume_id = f.perfume_id and o.in_stock and o.offer_type = any (f.types)
    and (f.size_ml is null or o.size_ml = f.size_ml)
  order by 1, o.total_cents is null, o.offer_id
  limit 1
) l on true;

create view public.my_alerts with (security_invoker = true) as
select a.id, o.perfume_id, p.brand, p.name, p.gender, p.concentration, o.shop_name, o.offer_type, o.size_ml,
  a.total_cents, a.delivery_known, a.created_at, a.read_at
from public.alerts a
join public.perfume_offers o on o.offer_id = a.offer_id
join public.perfumes p on p.id = o.perfume_id;
grant select on public.my_follows, public.my_alerts to authenticated;

-- The lowest price in stock at the end of each day of the last year, per type,
-- without delivery (its cost is not in the history). A price holds until the
-- next reading, and the last one until the day its page was last checked. One
-- value, [{day, offer_type, lowest_cents}]: the API gives a thousand rows at
-- most, and a year of three types has more.
create function public.price_history(perfume bigint, size int)
returns jsonb
language sql stable
set search_path = ''
as $$
  with mine as (
    select o.offer_id, o.offer_type, (o.checked_at at time zone 'Europe/Lisbon')::date as last_day,
      (select min(h.observed_at at time zone 'Europe/Lisbon')::date
        from public.price_points h where h.offer_id = o.offer_id) as first_day
    from public.perfume_offers o
    where o.perfume_id = perfume and o.size_ml = size
  ), days as (
    select d.day::date as day, m.offer_type, min(h.price_cents) as lowest_cents
    from mine m
    cross join lateral generate_series(
      greatest(m.first_day, current_date - 365)::timestamp, m.last_day, interval '1 day') as d(day)
    cross join lateral (
      select p.price_cents, p.in_stock from public.price_points p
      where p.offer_id = m.offer_id and (p.observed_at at time zone 'Europe/Lisbon')::date <= d.day
      order by p.observed_at desc, p.id desc
      limit 1
    ) h
    where h.in_stock
    group by 1, 2
  )
  select coalesce(jsonb_agg(to_jsonb(days) order by day, offer_type), '[]') from days
$$;

revoke all on function public.make_alerts(), public.price_history(bigint, int)
  from public, anon, authenticated;
grant execute on function public.make_alerts() to service_role;
grant execute on function public.price_history(bigint, int) to authenticated, service_role;

-- Two perfumes are one: whoever followed the second follows the first. Of two
-- follows the one with a target stays, or alerts would stop without a word.
create function public.merge_perfumes(kept bigint, gone bigint) returns void
language sql security definer
set search_path = ''
as $$
  update public.shop_products set perfume_id = kept where perfume_id = gone;
  update public.follows f set perfume_id = kept
    where f.perfume_id = gone and not exists (
      select from public.follows other where other.user_id = f.user_id and other.perfume_id = kept);
  update public.follows f set target_cents = o.target_cents, size_ml = o.size_ml, types = o.types
    from public.follows o
    where f.perfume_id = kept and o.perfume_id = gone and o.user_id = f.user_id
      and f.target_cents is null and o.target_cents is not null;
  delete from public.follows where perfume_id = gone;
  delete from public.perfumes where id = gone;
$$;
revoke all on function public.merge_perfumes(bigint, bigint) from public, anon, authenticated;

-- As before, but the merge is merge_perfumes().
-- The offers of one page; returns its perfume, which changes when a barcode
-- shows that two perfumes are one: of one house, one concentration and not for
-- opposite genders, because a shop's wrong barcode could not be undone. `complete`: every size was read, so an
-- offer not among them is no longer sold.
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
      (shop_product_id, sku, gtin, size_ml, offer_type, contents, price_cents, in_stock, checked_at)
    select product, n.sku, n.gtin, n.size_ml, n.offer_type, n.contents, n.price_cents, n.in_stock, read_at
    from jsonb_to_recordset(page_offers) as n(
      sku text, gtin text, size_ml int, offer_type public.offer_type, contents text,
      price_cents int, in_stock boolean)
    on conflict (shop_product_id, sku) do update set
      gtin = coalesce(excluded.gtin, o.gtin),
      size_ml = coalesce(excluded.size_ml, o.size_ml),
      contents = coalesce(excluded.contents, o.contents),
      offer_type = excluded.offer_type,
      price_cents = excluded.price_cents,
      in_stock = excluded.in_stock,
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
