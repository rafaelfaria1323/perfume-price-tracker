-- A third shop, mostly testers (docs/sources.md). Its delivery to Portugal is
-- what Rafael saw at its checkout; none is known to be free. The 5 €, free from
-- 79.99 €, on its pages is for Italy.
insert into public.shops (id, name, delivery_cents, delivery_checked_on)
  values ('cheprofumo', 'Che Profumo', 2100, '2026-12-25');
insert into public.fetch_state (source) values ('cheprofumo');

comment on column public.offers.contents is
  'What a gift set holds, when the page says it; ''no cap'' for a bottle without one.';

-- Two more names with two spellings (naming.ts); the rest is as it was.
create or replace function public.search_perfumes(q text, max int default 30)
returns table (id bigint, brand text, name text, gender text, concentration text,
  lowest_cents int, lowest_type public.offer_type, lowest_size_ml int, lowest_delivery_known boolean,
  lowest_checked_at timestamptz)
language sql stable
set search_path = ''
as $$
  with written as (
    select public.squash(w) as word
    from regexp_split_to_table(coalesce(q, ''), '\s+') w
  ), words as (
    select case when word = 'one' and exists (select from written where word = 'million') then '1'
      else case word when 'edp' then 'eaudeparfum' when 'edt' then 'eaudetoilette'
      when 'edc' then 'eaudecologne' when 'bulgari' then 'bvlgari' else word end end as word
    from written
    where word not in ('', 'and')
      and not (word = 'paco' and exists (select from written where word = 'rabanne'))
      and not (word in ('giorgio', 'emporio') and exists (select from written where word = 'armani'))
      and not (word = 'thierry' and exists (select from written where word = 'mugler'))
  )
  select p.id, p.brand, p.name, p.gender, p.concentration,
    l.cents, l.offer_type, l.size_ml, l.delivery_known, l.checked_at
  from public.perfumes p
  left join lateral (
    select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
      o.total_cents is not null as delivery_known, o.checked_at
    from public.perfume_offers o
    where o.perfume_id = p.id and o.in_stock
    order by 1, o.total_cents is null, o.offer_id
    limit 1
  ) l on true
  where exists (select from words)
    and not exists (select from words where p.search_key not like '%' || word || '%')
  order by extensions.similarity(p.search_key, public.squash(q)) desc, p.name, p.id
  limit least(greatest(max, 1), 100)
$$;

-- As before, but what was said of an offer goes when it is no longer true: this
-- shop uses a page again for another bottle.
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
      contents = case when o.offer_type = excluded.offer_type and o.contents <> 'no cap'
        then coalesce(excluded.contents, o.contents) else excluded.contents end,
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

select cron.schedule('list-cheprofumo', '*/5 3 * * 5', $$select public.ask_list('cheprofumo')$$);
