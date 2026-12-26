insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into perfumes (id, brand, name, concentration, match_key) overriding system value values
  (1, 'Dior', 'Un', 'parfum', 'un'), (2, 'Dior', 'Deux', 'parfum', 'deux'), (3, 'Dior', 'Trois', 'parfum', 'trois');
-- Were delivery ever counted again: Primor free from 25 €, unknown below;
-- Perfumes & Companhia 3 €, free from 35 €.
update shops set free_delivery_from_cents = 2500 where id = 'primor';
update shops set delivery_cents = 300, free_delivery_from_cents = 3500 where id = 'pc';
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/1', 'Un', 'bottle', 1),
  (2, 'pc', 'https://www.perfumesecompanhia.pt/1', 'Un', 'bottle', 1),
  (3, 'primor', 'https://pt.primor.eu/2', 'Deux', 'bottle', 2);
insert into offers (id, shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
  overriding system value values
  (1, 1, 'b80', 80, 'bottle', 9000, true, now()),
  (2, 1, 't80', 80, 'tester', 7000, true, now()),
  (3, 2, 'b80', 80, 'bottle', 9500, true, now()),
  (4, 1, 'b30', 30, 'bottle', 2000, true, now()),
  (5, 1, 'b50', 50, 'bottle', 5000, true, now() - interval '2 days'),
  (6, 1, 'b200', 200, 'bottle', 4000, false, now());
select setval(pg_get_serial_sequence('offers', 'id'), 100);

-- Each user has their own follows, and only the app's columns to write.
set local role authenticated;
set local test.uid = '00000000-0000-0000-0000-00000000000b';
insert into follows (perfume_id, size_ml, target_cents) values (1, 80, 6000);
set local test.uid = '00000000-0000-0000-0000-00000000000a';
insert into follows (perfume_id, size_ml, target_cents) values (1, 50, 100);
-- As the app changes it.
insert into follows (perfume_id, size_ml, target_cents, types) values (1, 80, 9200, '{bottle}')
  on conflict (user_id, perfume_id) do update set perfume_id = excluded.perfume_id,
    size_ml = excluded.size_ml, target_cents = excluded.target_cents, types = excluded.types;
do $$ declare n int; begin
  assert (select count(*) from follows) = 1, 'only mine';
  assert (select types from follows) = '{bottle}';
  update follows set target_cents = 1 where user_id <> auth.uid();
  get diagnostics n = row_count;
  assert n = 0, 'nobody else''s';
  begin
    insert into follows (user_id, perfume_id) values ('00000000-0000-0000-0000-00000000000b', 2);
    assert false, 'followed for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into follows (perfume_id, types) values (2, '{}');
    assert false, 'followed nothing';
  exception when check_violation then null; end;
  begin
    perform make_alerts();
    assert false, 'users make no alerts';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- At or below the target, of a chosen type and size, in stock, seen lately.
do $$ declare found alerts; begin
  assert make_alerts() = 1, 'one alert';
  select * into strict found from alerts;
  assert found.offer_id = 1 and found.total_cents = 9000 and found.delivery_known
    and found.user_id = '00000000-0000-0000-0000-00000000000a', found::text;
  assert make_alerts() = 0, 'not twice';
  -- The other shop is dearer: nothing to say about it.
  update follows set target_cents = 9500;
  update offers set price_cents = 5500 where id = 2;
  assert make_alerts() = 2, 'the cheapest tester and bottle, for the one who wants every type';
  assert (select array_agg(offer_id order by offer_id) from alerts
    where user_id = '00000000-0000-0000-0000-00000000000b') = '{1,2}';
  assert not exists (select from alerts where offer_id in (3, 4, 5, 6)), 'dearer, small, old, sold out';
end $$;

-- Each a day later than the last.
create function pg_temp.next_day() returns void language sql as $$
  update alerts set created_at = created_at - interval '1 day';
  update price_points set observed_at = observed_at - interval '1 day';
$$;
do $$ begin
  delete from follows where user_id <> '00000000-0000-0000-0000-00000000000a';
  perform pg_temp.next_day();
  update offers set price_cents = 9100 where id = 1;
  assert make_alerts() = 0, 'dearer than before';
  perform pg_temp.next_day();
  update offers set price_cents = 8900 where id = 1;
  assert make_alerts() = 1, 'lower than ever';
  perform pg_temp.next_day();
  update offers set in_stock = false where id = 1;
  update offers set in_stock = false where id = 3;
  assert make_alerts() = 0, 'gone';
  perform pg_temp.next_day();
  update offers set in_stock = true where id = 1;
  assert make_alerts() = 1, 'back in stock at a good price';
  perform pg_temp.next_day();
  update offers set price_cents = 9900 where id = 1;
  perform pg_temp.next_day();
  update offers set price_cents = 8900 where id = 1;
  assert make_alerts() = 1, 'back below the target';
  perform pg_temp.next_day();
  assert make_alerts() = 0, 'still there';
end $$;

-- Above the target counts delivery too: 35.50 with none, then 34.50 + 3.
do $$ begin
  update offers set in_stock = false where id = 1;
  update offers set in_stock = true, price_cents = 3550 where id = 3;
  update follows set target_cents = 3600;
  assert make_alerts() = 1, 'free delivery';
  perform pg_temp.next_day();
  update offers set price_cents = 3450 where id = 3;
  assert make_alerts() = 0, 'with delivery it is above';
  perform pg_temp.next_day();
  update offers set price_cents = 3550 where id = 3;
  assert make_alerts() = 1, 'back at the target';
  delete from alerts where offer_id = 3;
end $$;

-- Unknown delivery: the price alone is compared, and the alert says so.
do $$ begin
  update follows set size_ml = 30, target_cents = 2000;
  assert make_alerts() = 1;
  assert (select not delivery_known and total_cents = 2000 from alerts where offer_id = 4);
  update follows set target_cents = null;
  delete from alerts;
  assert make_alerts() = 0, 'no target, no alert';
end $$;

-- The lists the app shows, and an alert that can only be marked read.
insert into alerts (user_id, offer_id, total_cents, delivery_known)
  select id, 2, 5500, true from auth.users;
set local role authenticated;
do $$ declare mine my_follows; told my_alerts; begin
  select * into strict mine from my_follows;
  assert mine.name = 'Un' and mine.lowest_cents = 2000 and mine.lowest_size_ml = 30
    and not mine.lowest_delivery_known and mine.lowest_type = 'bottle', mine::text;
  select * into strict told from my_alerts;
  assert told.concentration = 'parfum' and told.gender = '', 'which of its kinds';
  assert told.perfume_id = 1 and told.shop_name = 'Primor' and told.offer_type = 'tester'
    and told.size_ml = 80 and told.total_cents = 5500 and told.read_at is null, told::text;
  update alerts set read_at = now();
  begin
    update alerts set total_cents = 1;
    assert false, 'alerts are not theirs to change';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin assert (select count(*) from alerts where read_at is null) = 1, 'the other''s stays unread'; end $$;

-- A price holds until it changes, and no longer than it was last checked. One
-- value: Supabase gives a thousand rows at most, and a year has more.
create function pg_temp.history(size int) returns table (day date, offer_type offer_type, lowest_cents int)
  language sql as $$ select * from jsonb_to_recordset(price_history(1, size))
    as r(day date, offer_type offer_type, lowest_cents int) $$;
do $$ declare told text; begin
  delete from price_points where offer_id in (1, 3);
  update offers set in_stock = true, checked_at = now() - interval '1 day' where id = 1;
  update offers set in_stock = true, checked_at = now() where id = 3;
  delete from price_points where offer_id in (1, 3);
  insert into price_points (offer_id, price_cents, in_stock, observed_at) values
    (1, 9000, true, now() - interval '5 days'),
    (1, 8000, true, now() - interval '3 days'),
    (3, 8500, true, now() - interval '4 days'),
    (3, 7000, false, now() - interval '2 days'),
    (3, 9500, true, now() - interval '1 day');
  select string_agg(((now() at time zone 'Europe/Lisbon')::date - day) || ':' || lowest_cents, ' ' order by day)
    into told from pg_temp.history(80) where offer_type = 'bottle';
  assert told = '5:9000 4:8500 3:8000 2:8000 1:8000 0:9500', told;
  assert price_history(1, 100) = '[]';
end $$;

-- Two perfumes that turn out to be one: whoever followed either still does,
-- with the target there was.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000c');
do $$ begin
  delete from follows;
  insert into follows (user_id, perfume_id, size_ml, target_cents, types) values
    ('00000000-0000-0000-0000-00000000000c', 1, null, null, default),
    ('00000000-0000-0000-0000-00000000000c', 2, 80, 5000, '{tester}');
  insert into follows (user_id, perfume_id, target_cents) values
    ('00000000-0000-0000-0000-00000000000a', 2, 5000),
    ('00000000-0000-0000-0000-00000000000b', 1, 6000), ('00000000-0000-0000-0000-00000000000b', 2, 7000);
  update offers set gtin = '0000000000017' where id = 1;
  assert save_page(3, '[{"sku": "x", "gtin": "0000000000017", "size_ml": 80, "offer_type": "bottle",
    "price_cents": 8800, "in_stock": true}]', true, 'Dior', 'Deux') = 1;
  assert (select array_agg(perfume_id || ':' || target_cents order by user_id) from follows) = '{1:5000,1:6000,1:5000}';
  assert (select size_ml = 80 and types = '{tester}' from follows where user_id::text like '%c'), 'and what it is for';
  assert not exists (select from perfumes where id = 2);
end $$;
