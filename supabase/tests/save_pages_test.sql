-- The weekly list.
do $$ declare added int; begin
  added := save_catalogue('primor', '[
    {"url":"https://pt.primor.eu/a-1.html","title":"Givenchy Linterdit","match_key":"givenchy linterdit","gender":"","concentration":"eau de parfum","offer_type":"bottle"},
    {"url":"https://pt.primor.eu/b-2.html","title":"Givenchy Linterdit","match_key":"givenchy linterdit","gender":"","concentration":"eau de parfum","offer_type":"gift_set"},
    {"url":"https://pt.primor.eu/c-3.html","title":"Givenchy Linterdit","match_key":"givenchy linterdit","gender":"","concentration":"eau de toilette","offer_type":"bottle"}]');
  assert added = 3;
  assert (select count(*) from perfumes) = 2, 'one perfume per name and concentration';
  added := save_catalogue('pc', '[
    {"url":"https://www.perfumesecompanhia.pt/d/4M.html","title":"Givenchy Interdit","match_key":"givenchy interdit","gender":"","concentration":"eau de parfum","offer_type":"bottle"}]');
  assert added = 1;
  assert (select count(*) from perfumes) = 3;
end $$;

-- A page read in full.
do $$ declare a bigint; perfume bigint; begin
  select id, perfume_id into a, perfume from shop_products where url like '%a-1.html';
  assert save_page(a, '[
    {"sku":"50","gtin":"0000000000050","size_ml":50,"offer_type":"bottle","contents":null,"price_cents":5000,"in_stock":true},
    {"sku":"80","gtin":"0000000000080","size_ml":80,"offer_type":"bottle","contents":null,"price_cents":8000,"in_stock":true}]',
    true, 'Givenchy', 'Linterdit') = perfume;
  assert (select brand || '/' || name from perfumes where id = perfume) = 'Givenchy/Linterdit';
  assert (select count(*) from search_perfumes('givenchy linterdit')) = 2, 'still found both ways';
  assert (select checked_at is not null and not needs_review and not failed
    and retry_at > now() + interval '5 hours' from shop_products where id = a);

  -- Next time one size is gone and the other has a new price and no barcode.
  perform save_page(a, '[
    {"sku":"80","gtin":null,"size_ml":80,"offer_type":"bottle","contents":null,"price_cents":7500,"in_stock":true}]',
    true, 'OTHER', 'Other');
  assert (select not in_stock and price_cents = 5000 from offers where sku = '50'), 'gone: out of stock, price kept';
  assert (select price_cents = 7500 and gtin = '0000000000080' from offers where sku = '80');
  assert (select brand from perfumes where id = perfume) = 'Givenchy', 'the first name stays';
end $$;

-- Read only in part: the sizes not seen are left as they were.
do $$ declare a bigint; before timestamptz; begin
  select id into a from shop_products where url like '%a-1.html';
  update offers set in_stock = true where sku = '50';
  update shop_products set checked_at = '2026-01-01' where id = a;
  perform save_page(a, '[
    {"sku":"80","gtin":null,"size_ml":80,"offer_type":"bottle","contents":null,"price_cents":7400,"in_stock":true}]',
    false, '', '');
  assert (select in_stock from offers where sku = '50');
  assert (select checked_at = '2026-01-01' and failed and retry_at > now() + interval '5 hours'
    from shop_products where id = a), 'what was read is not read again for 6 hours';
end $$;

-- A bottle whose size we cannot read asks for a look; a set does not.
do $$ declare b bigint; c bigint; begin
  select id into b from shop_products where url like '%b-2.html';
  select id into c from shop_products where url like '%c-3.html';
  perform save_page(b, '[{"sku":"s","gtin":null,"size_ml":null,"offer_type":"gift_set","contents":"50 ml + 10 ml","price_cents":9000,"in_stock":true}]', true, 'Givenchy', 'Linterdit');
  assert (select not needs_review from shop_products where id = b);
  assert (select contents from perfume_offers where price_cents = 9000) = '50 ml + 10 ml';
  perform save_page(c, '[{"sku":"t","gtin":"0000000000080","size_ml":null,"offer_type":"bottle","contents":null,"price_cents":4000,"in_stock":true}]', true, 'Givenchy', 'Linterdit');
  assert (select needs_review from shop_products where id = c);
  assert (select count(*) from perfumes) = 3, 'one barcode under two concentrations merges nothing';
end $$;

-- The same barcode and concentration in two perfumes: they are one.
do $$ declare a bigint; d bigint; result bigint; begin
  select perfume_id into a from shop_products where url like '%a-1.html';
  select id into d from shop_products where url like '%d/4M.html';
  result := save_page(d, '[{"sku":"9","gtin":"0000000000080","size_ml":80,"offer_type":"bottle","contents":null,"price_cents":7845,"in_stock":true}]', true, 'Givenchy', 'Interdit');
  assert result = a, 'the older one stays';
  assert (select count(*) from perfumes) = 2;
  assert (select count(distinct shop_id) from perfume_offers where perfume_id = a) = 2, 'both shops side by side';
  -- The next weekly list does not split them again.
  assert save_catalogue('pc', '[
    {"url":"https://www.perfumesecompanhia.pt/d/4M.html","title":"Givenchy Interdit","match_key":"givenchy interdit","gender":"","concentration":"eau de parfum","offer_type":"bottle"}]') = 0;
  assert (select count(*) from perfumes) = 2;
  assert (select perfume_id from shop_products where id = d) = a;
end $$;

-- A page we could not read keeps what we knew, and is not read again at once.
do $$ declare a bigint; begin
  select id into a from shop_products where url like '%a-1.html';
  update shop_products set failed = false, retry_at = null, needs_review = false where id = a;
  perform mark_failed(a, false);
  assert (select failed and not needs_review and retry_at < now() + interval '20 minutes'
    from shop_products where id = a), 'no answer: soon again';
  perform mark_failed(a, true);
  assert (select failed and needs_review and retry_at > now() + interval '5 hours'
    and checked_at = '2026-01-01' from shop_products where id = a), 'its age is not hidden';
  assert (select count(*) from offers where shop_product_id = a) = 2;
  assert (select price_cents from offers where sku = '80') = 7400;
end $$;

-- An address gone from the list stays, with the date it was last there.
do $$ begin
  update shop_products set last_listed_at = '2026-01-01' where shop_id = 'primor';
  perform save_catalogue('primor', '[
    {"url":"https://pt.primor.eu/a-1.html","title":"x","match_key":"x","gender":"","concentration":"parfum","offer_type":"bottle"}]');
  assert (select count(*) from shop_products where shop_id = 'primor') = 3;
  assert (select count(*) from shop_products where last_listed_at = '2026-01-01') = 2;
end $$;

-- "Para ele" and "para ela" of one name are two perfumes; a page that does not
-- say which joins them only when there is one.
do $$
declare ids bigint[];
begin
  perform save_catalogue('primor', '[
    {"url":"https://pt.primor.eu/i-1.html","title":"CK In2u","match_key":"ck in2u","gender":"w","concentration":"eau de toilette","offer_type":"bottle"},
    {"url":"https://pt.primor.eu/i-2.html","title":"CK In2u","match_key":"ck in2u","gender":"m","concentration":"eau de toilette","offer_type":"bottle"},
    {"url":"https://pt.primor.eu/i-3.html","title":"CK In2u","match_key":"ck in2u","gender":"m","concentration":"eau de toilette","offer_type":"gift_set"},
    {"url":"https://pt.primor.eu/h-1.html","title":"Hugo","match_key":"hugo","gender":"","concentration":"eau de toilette","offer_type":"bottle"}]');
  perform save_catalogue('pc', '[
    {"url":"https://www.perfumesecompanhia.pt/i/1M.html","title":"CK In2u","match_key":"ck in2u","gender":"","concentration":"eau de toilette","offer_type":"bottle"},
    {"url":"https://www.perfumesecompanhia.pt/h/1M.html","title":"Hugo","match_key":"hugo","gender":"m","concentration":"eau de toilette","offer_type":"bottle"},
    {"url":"https://www.perfumesecompanhia.pt/h/2M.html","title":"Hugo","match_key":"hugo","gender":"","concentration":"eau de toilette","offer_type":"gift_set"}]');
  select array_agg(perfume_id order by url) into ids from shop_products where title = 'CK In2u';
  assert ids[1] <> ids[2] and ids[2] = ids[3] and ids[4] not in (ids[1], ids[2]), ids::text;
  assert (select count(distinct perfume_id) from shop_products where title = 'Hugo') = 1;
  assert (select array_agg(gender order by gender) from search_perfumes('in2u')) = '{"",m,w}';
  assert (select gender from search_perfumes('hugo')) = 'm';
end $$;

-- A shop's wrong barcode must not make one perfume of two.
do $$
declare w bigint; m bigint; h bigint;
  offer constant jsonb := '[{"sku":"1","gtin":"3600000000001","size_ml":50,"offer_type":"bottle","contents":null,"price_cents":4000,"in_stock":true}]';
begin
  select id into w from shop_products where url like '%/i-1.html';
  select id into m from shop_products where url like '%/i-2.html';
  select id into h from shop_products where url like '%/h-1.html';
  perform save_page(w, offer, true, 'Calvin Klein', 'CK In2u'), save_page(m, offer, true, 'Calvin Klein', 'CK In2u');
  perform save_page(h, offer, true, 'Hugo Boss', 'Hugo');
  assert (select count(distinct perfume_id) from shop_products where id in (w, m, h)) = 3;
end $$;

set local role authenticated;
do $$
declare statement text;
begin
  foreach statement in array array[
    'select save_catalogue(''pc'', ''[]'')', 'select save_page(1, ''[]'', true, '''', '''')',
    'select mark_failed(1, true)'
  ] loop
    begin
      execute statement;
      assert false, 'a user could run: ' || statement;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
set local role service_role;
select save_catalogue('pc', '[]'), mark_failed(1, true);
reset role;
