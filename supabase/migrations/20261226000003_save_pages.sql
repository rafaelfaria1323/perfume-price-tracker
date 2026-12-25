-- What the Edge Functions write, each call all or nothing.

-- The shop's list. An address already known keeps its perfume, which may
-- since have been merged into another one. "Para ele" and "para ela" are never
-- one perfume; an address that says neither joins either, but not when there
-- are both.
create function public.save_catalogue(shop text, products jsonb) returns int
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
      gender text, concentration text, offer_type public.offer_type)
    left join public.shop_products s on s.url = p.url
    order by p.url
  loop
    if item.known is not null then
      update public.shop_products set last_listed_at = now() where id = item.known;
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
    insert into public.shop_products (shop_id, url, title, offer_type, perfume_id)
      values (shop, item.url, item.title, item.offer_type, target.id);
    added := added + 1;
  end loop;
  return added;
end $$;

-- The offers of one page; returns its perfume, which changes when a barcode
-- shows that two perfumes are one: of one house, one concentration and not for
-- opposite genders, because a shop's wrong barcode could not be undone. `complete`: every size was read, so an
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
    update public.shop_products set perfume_id = least(mine, twin)
      where perfume_id = greatest(mine, twin);
    delete from public.perfumes where id = greatest(mine, twin);
    mine := least(mine, twin);
  end loop;
  return mine;
end $$;

-- Nothing could be read: the last known offers stay, with their own check
-- times. A page that made no sense gets the usual 6 hours and a look; one that
-- did not answer is tried again sooner.
create function public.mark_failed(product bigint, unreadable boolean) returns void
language sql security definer
set search_path = ''
as $$
  update public.shop_products set failed = true, needs_review = needs_review or unreadable,
      retry_at = clock_timestamp() +
        case when unreadable then interval '6 hours' else interval '15 minutes' end
    where id = product
$$;

revoke all on function public.save_catalogue(text, jsonb),
  public.save_page(bigint, jsonb, boolean, text, text),
  public.mark_failed(bigint, boolean) from public, anon, authenticated;
grant execute on function public.save_catalogue(text, jsonb),
  public.save_page(bigint, jsonb, boolean, text, text),
  public.mark_failed(bigint, boolean) to service_role;
