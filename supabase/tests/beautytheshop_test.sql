-- The seventeenth shop: its own turn, one perfume with the others, and each
-- size at an address of its own.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('beautytheshop') = 0, 'its own turn';
  perform save_catalogue('scentamor', '[
    {"url": "https://www.scentamor.de/products/marfa", "title": "Memo Paris Marfa",
     "match_key": "marfa memo paris", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  perform save_catalogue('beautytheshop', '[
    {"url": "https://www.beautytheshop.com/pt/perfume/perfume-de-mulher/memo-paris-marfa-eau-de-parfum-spray-75ml-10",
     "title": "Memo Paris Marfa", "match_key": "marfa memo paris", "gender": "",
     "concentration": "eau de parfum", "offer_type": "bottle"},
    {"url": "https://www.beautytheshop.com/pt/perfume/perfume-de-mulher/memo-paris-marfa-eau-de-parfum-spray-10ml-10",
     "title": "Memo Paris Marfa", "match_key": "marfa memo paris", "gender": "",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('scentamor', 'beautytheshop');
  assert found = 1, 'one perfume';
  perform save_page(p.id, jsonb_build_array(jsonb_build_object(
      'sku', p.id::text, 'gtin', null, 'offer_type', 'bottle', 'contents', null, 'in_stock', true,
      'size_ml', case when p.url like '%-75ml-%' then 75 else 10 end,
      'price_cents', case when p.url like '%-75ml-%' then 17500 else 4500 end)),
      true, 'Memo Paris', 'Marfa')
    from shop_products p where p.shop_id = 'beautytheshop';
  assert (select array_agg(size_ml || ' ' || shop_name order by price_cents)
    = '{"10 Beauty The Shop","75 Beauty The Shop"}'
    from perfume_offers where perfume_id = perfume), 'both sizes';
end $$;
