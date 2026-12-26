-- Some shops write the scent family of what they sell, for many more perfumes
-- than Scento knows. It is kept with the shop's product, in the words of
-- supabase/functions/_shared/families.ts.
alter table public.shop_products add column family text;

-- Scento's when it knows the perfume, else what most of its shops say,
-- each counted once; as many for each: a clear word before a vague one, then by
-- the alphabet. The app reads it as a column of the perfume too.
create function public.scent_family(perfume public.perfumes) returns text
language sql stable
set search_path = ''
as $$
  select coalesce(perfume.info ->> 'family', (
    select s.family from public.shop_products s
    where s.perfume_id = perfume.id and s.family is not null
    group by s.family
    order by count(distinct s.shop_id) desc, s.family in ('Aromatic', 'Fresh', 'Chypre'), s.family
    limit 1))
$$;
revoke all on function public.scent_family(public.perfumes) from public, anon, authenticated;
grant execute on function public.scent_family(public.perfumes) to authenticated, service_role;

-- As before, and with the family; a list that does not tell it leaves it.
create or replace function public.save_catalogue(shop text, products jsonb) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  item record;
  target public.perfumes;
  added int := 0;
begin
  perform pg_advisory_xact_lock(1);
  for item in
    select distinct on (p.url) p.*, s.id as known
    from jsonb_to_recordset(products) as p(url text, title text, match_key text,
      gender text, concentration text, offer_type public.offer_type, family text)
    left join public.shop_products s on s.url = p.url
    order by p.url
  loop
    if item.known is not null then
      update public.shop_products set last_listed_at = now(), family = coalesce(item.family, family)
        where id = item.known;
      continue;
    end if;
    select p.* into target from public.perfumes p
      where p.match_key = item.match_key and p.concentration = item.concentration
        and (p.gender in ('', item.gender) or item.gender = '' and not exists (
          select from public.perfumes other
          where other.match_key = p.match_key and other.concentration = p.concentration
            and other.gender <> p.gender))
      order by p.gender = item.gender desc limit 1;
    if target.id is null then
      insert into public.perfumes (name, match_key, gender, concentration)
        values (item.title, item.match_key, item.gender, item.concentration)
        returning * into target;
    elsif target.gender = '' and item.gender <> '' then
      update public.perfumes set gender = item.gender where id = target.id;
    end if;
    insert into public.shop_products (shop_id, url, title, offer_type, perfume_id, family)
      values (shop, item.url, item.title, item.offer_type, target.id, item.family);
    added := added + 1;
  end loop;
  return added;
end $$;

create or replace function public.search_perfumes(q text, max int default 30)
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
    public.scent_family(p)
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

create or replace view public.my_follows with (security_invoker = true) as
select f.perfume_id, p.brand, p.name, p.gender, p.concentration,
  f.size_ml, f.target_cents, f.types, f.created_at,
  l.cents as lowest_cents, l.offer_type as lowest_type, l.size_ml as lowest_size_ml,
  l.delivery_known as lowest_delivery_known, l.checked_at as lowest_checked_at,
  l.pre_order as lowest_pre_order, public.scent_family(p) as family, l.shop_name as lowest_shop_name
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
  public.scent_family(p) as family
from public.alerts a
join public.perfume_offers o on o.offer_id = a.offer_id
join public.perfumes p on p.id = o.perfume_id;
