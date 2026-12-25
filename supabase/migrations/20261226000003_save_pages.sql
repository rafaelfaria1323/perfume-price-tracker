-- What the Edge Functions write, each call all or nothing.

-- The shop's list. An address already known keeps its perfume, which may
-- since have been merged into another one.
create function public.save_catalogue(shop text, products jsonb) returns int
language plpgsql security definer
set search_path = ''
as $$
declare added int;
begin
  perform pg_advisory_xact_lock(1);
  create temporary table listed on commit drop as
    select distinct on (p.url) p.*
    from jsonb_to_recordset(products) as p(
      url text, title text, match_key text, concentration text, offer_type public.offer_type)
    order by p.url;
  update public.shop_products s set last_listed_at = now()
    from pg_temp.listed l where s.url = l.url;
  delete from pg_temp.listed l
    where exists (select from public.shop_products s where s.url = l.url);
  insert into public.perfumes (name, match_key, concentration)
    select distinct on (l.match_key, l.concentration) l.title, l.match_key, l.concentration
    from pg_temp.listed l
    order by l.match_key, l.concentration, length(l.title), l.title
    on conflict (match_key, concentration) do nothing;
  insert into public.shop_products (shop_id, url, title, offer_type, perfume_id)
    select shop, l.url, l.title, l.offer_type, p.id
    from pg_temp.listed l
    join public.perfumes p on p.match_key = l.match_key and p.concentration = l.concentration;
  get diagnostics added = row_count;
  drop table pg_temp.listed;
  return added;
end $$;

-- The offers of one page; returns its perfume, which changes when a barcode
-- shows that two perfumes are one. `complete`: every size was read, so an
-- offer not among them is no longer sold.
create function public.save_page(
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
  loop
    update public.shop_products set perfume_id = least(mine, twin)
      where perfume_id = greatest(mine, twin);
    delete from public.perfumes where id = greatest(mine, twin);
    mine := least(mine, twin);
  end loop;
  return mine;
end $$;

-- The page answered but made no sense: keep the last known offers, with their
-- own check times, and wait the usual 6 hours before trying again.
create function public.mark_unreadable(product bigint) returns void
language sql security definer
set search_path = ''
as $$
  update public.shop_products set needs_review = true, checked_at = clock_timestamp()
    where id = product
$$;

revoke all on function public.save_catalogue(text, jsonb),
  public.save_page(bigint, jsonb, boolean, text, text),
  public.mark_unreadable(bigint) from public, anon, authenticated;
grant execute on function public.save_catalogue(text, jsonb),
  public.save_page(bigint, jsonb, boolean, text, text),
  public.mark_unreadable(bigint) to service_role;
