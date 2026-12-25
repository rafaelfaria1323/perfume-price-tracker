update shops set delivery_cents = null, free_delivery_from_cents = null;
insert into perfumes (id, brand, name, concentration, match_key) overriding system value values
  (1, 'Givenchy', 'L''Interdit', 'eau de parfum', 'givenchy linterdit'),
  (2, 'Lancôme', 'La Vie Est Belle', 'eau de parfum', 'belle est la lancome vie'),
  (3, null, 'dior sauvage', 'eau de toilette', 'dior sauvage');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'bottle', 1),
  (2, 'pc', 'https://www.perfumesecompanhia.pt/b', 'b', 'gift_set', 1),
  (3, 'primor', 'https://pt.primor.eu/t.html', 't', 'tester', 1);
insert into offers (id, shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
overriding system value values
  (1, 1, 'a80', 80, 'bottle', 8750, true, now()),
  (2, 1, 'a?', null, 'bottle', 100, true, now()),
  (3, 2, 'set', null, 'gift_set', 9900, true, now()),
  (4, 3, 't80', 80, 'tester', 7000, false, now());

-- Search: accents, apostrophes, word order.
do $$ begin
  assert (select count(*) from search_perfumes('l''interdit givenchy')) = 1, 'apostrophe, other order';
  assert (select count(*) from search_perfumes('linterdit')) = 1, 'no apostrophe';
  assert (select count(*) from search_perfumes('L’Interdit')) = 1, 'curly apostrophe';
  assert (select count(*) from search_perfumes('l-interdit')) = 1, 'hyphen';
  assert (select id from search_perfumes('lancome belle')) = 2, 'no accent';
  assert (select id from search_perfumes('SAUVAGE')) = 3, 'capitals, no brand yet';
  assert (select count(*) from search_perfumes('   ')) = 0, 'blank finds nothing';
  assert (select count(*) from search_perfumes('%')) = 0, 'a wildcard finds nothing';
  assert (select count(*) from search_perfumes('givenchy belle')) = 0, 'every word must match';
  assert (select count(*) from search_perfumes('eau', 1)) = 1, 'the limit holds';
end $$;

-- Delivery: unknown until read, then free from a threshold.
do $$ begin
  assert (select total_cents is null and delivery_cents is null and price_cents = 8750
          from perfume_offers where offer_id = 1), 'unknown delivery is not free';
  update shops set delivery_cents = 499, free_delivery_from_cents = 5000 where id = 'primor';
  assert (select total_cents from perfume_offers where offer_id = 1) = 8750, 'free above the threshold';
  update shops set free_delivery_from_cents = 10000 where id = 'primor';
  assert (select total_cents from perfume_offers where offer_id = 1) = 9249, 'paid below it';
  update shops set free_delivery_from_cents = null where id = 'primor';
  assert (select total_cents from perfume_offers where offer_id = 1) = 9249, 'never free';
  assert (select lowest_cents from search_perfumes('linterdit')) = 9249,
    'the lowest is in stock, has a readable size and includes delivery when known';
end $$;

-- An offer without a size is left out, unless it is a gift set.
do $$ begin
  assert not exists (select from perfume_offers where offer_id = 2), 'bottle without a size';
  assert exists (select from perfume_offers where offer_id = 3), 'set without a size';
end $$;

-- History: a point only when the price or the stock changes.
do $$ begin
  update offers set price_cents = 8750, checked_at = now() where id = 1;
  assert (select count(*) from price_points where offer_id = 1) = 1, 'same price, no point';
  update offers set price_cents = 8400 where id = 1;
  assert (select count(*) from price_points where offer_id = 1) = 2, 'new price, new point';
  update offers set price_cents = 8800 where id = 1;
  assert (select lowest_cents from perfume_lowest(1) where size_ml = 80 and offer_type = 'bottle') = 8400;
  assert (select lowest_cents from perfume_lowest(1) where size_ml = 80 and offer_type is null) = 8400,
    'overall; the tester was never in stock';
  assert (select count(*) from perfume_lowest(1) where offer_type = 'tester') = 0;
  assert (select lowest_cents from perfume_lowest(1) where size_ml is null and offer_type = 'gift_set') = 9900;
end $$;

do $$ begin
  insert into offers (shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
    values (1, 'zero', 80, 'bottle', 0, true, now());
  assert false, 'a price of 0 was accepted';
exception when check_violation then null;
end $$;

-- Who may do what.
set local role anon;
do $$ begin
  perform 1 from perfumes;
  assert false, 'anon read perfumes';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform search_perfumes('dior');
  assert false, 'anon searched';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role authenticated;
do $$ begin
  assert (select count(*) from perfumes) = 3;
  assert (select count(*) from perfume_offers) = 3;
  assert (select count(*) from search_perfumes('dior')) = 1;
end $$;
do $$
declare statement text;
begin
  foreach statement in array array[
    'insert into perfumes (name, concentration, match_key) values (''x'', ''parfum'', ''x'')',
    'update offers set price_cents = 1 where id = 1',
    'delete from price_points where offer_id = 1',
    'update shops set delivery_cents = 0 where id = ''pc''',
    'truncate shop_products cascade'
  ] loop
    begin
      execute statement;
      assert false, 'a user could run: ' || statement;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

-- The names people use, whatever the shops write.
do $$ begin
  update perfumes set brand = null, name = 'Rabanne 1 Million', concentration = 'eau de toilette' where id = 1;
  update perfumes set brand = null, name = 'Armani Si', concentration = 'eau de parfum' where id = 2;
  update perfumes set brand = null, name = 'Dolce Gabbana Light Blue', concentration = 'eau de toilette' where id = 3;
  assert (select id from search_perfumes('paco rabanne 1 million')) = 1;
  assert (select id from search_perfumes('One Million')) = 1;
  assert (select id from search_perfumes('giorgio armani sì edp')) = 2;
  assert (select id from search_perfumes('emporio armani si')) = 2;
  assert (select id from search_perfumes('dolce and gabbana light blue')) = 3;
  assert (select id from search_perfumes('Dolce & Gabbana light blue EDT')) = 3;
  assert (select count(*) from search_perfumes('armani si edt')) = 0;
  assert (select count(*) from search_perfumes('and')) = 0, 'nothing but a filler';
  assert (select count(*) from search_perfumes('paco')) = 0, 'alone it is a word like any other';
end $$;
