-- The lists show each perfume in the colour of its scent family, and the home
-- page says which shop reached a target. Both are new last columns: a copy of
-- the app that does not know them reads the rest as before.
drop function public.search_perfumes(text, int);
create function public.search_perfumes(q text, max int default 30)
returns table (id bigint, brand text, name text, gender text, concentration text,
  lowest_cents int, lowest_type public.offer_type, lowest_size_ml int, lowest_delivery_known boolean,
  lowest_checked_at timestamptz, lowest_pre_order boolean, family text)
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
    l.cents, l.offer_type, l.size_ml, l.delivery_known, l.checked_at, l.pre_order,
    p.info ->> 'family'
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
  l.pre_order as lowest_pre_order, p.info ->> 'family' as family, l.shop_name as lowest_shop_name
from public.follows f
join public.perfumes p on p.id = f.perfume_id
left join lateral (
  select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
    o.total_cents is not null as delivery_known, o.checked_at, o.pre_order, o.shop_name
  from public.perfume_offers o
  where o.perfume_id = f.perfume_id and o.in_stock and o.offer_type = any (f.types)
    and (f.size_ml is null or o.size_ml = f.size_ml)
  order by 1, o.total_cents is null, o.pre_order, o.offer_id
  limit 1
) l on true;

create or replace view public.my_alerts with (security_invoker = true) as
select a.id, o.perfume_id, p.brand, p.name, p.gender, p.concentration, o.shop_name, o.offer_type, o.size_ml,
  a.total_cents, a.delivery_known, a.created_at, a.read_at, o.pre_order,
  p.info ->> 'family' as family
from public.alerts a
join public.perfume_offers o on o.offer_id = a.offer_id
join public.perfumes p on p.id = o.perfume_id;
