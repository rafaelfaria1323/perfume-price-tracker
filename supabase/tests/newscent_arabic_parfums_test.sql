-- The tenth and eleventh shops: their own turns, and one perfume in both.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('newscent') = 0 and claim_fetch('arabicparfums') = 0, 'their own turns';
  perform save_catalogue('newscent', '[
    {"url": "https://www.newscent.pt/products/lattafa-khamrah", "title": "Lattafa Khamrah",
     "match_key": "khamrah lattafa", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  perform save_catalogue('arabicparfums', '[
    {"url": "https://arabicparfums.com/products/khamrah-lattafa-100ml", "title": "Lattafa Khamrah",
     "match_key": "khamrah lattafa", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('newscent', 'arabicparfums');
  assert found = 1, 'one perfume';
  perform save_page(p.id, format('[{"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "bottle",
    "contents": null, "price_cents": %s, "in_stock": true}]',
    case p.shop_id when 'newscent' then 3100 else 2999 end)::jsonb, true, 'Lattafa', 'Khamrah')
    from shop_products p where p.shop_id in ('newscent', 'arabicparfums');
  assert (select array_agg(shop_name order by price_cents) = '{Arabic Parfums,Newscent}'
    from perfume_offers where perfume_id = perfume), 'their offers';
end $$;
