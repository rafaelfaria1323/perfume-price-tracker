-- The twelfth shop: its own turn, and one perfume with the others.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('perfumesclub') = 0, 'its own turn';
  perform save_catalogue('newscent', '[
    {"url": "https://www.newscent.pt/products/lattafa-khamrah", "title": "Lattafa Khamrah",
     "match_key": "khamrah lattafa", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  perform save_catalogue('perfumesclub', '[
    {"url": "https://www.perfumesclub.pt/pt/lattafa/khamrah-eau-de-parfum-vaporizador/p_697214/",
     "title": "Lattafa Khamrah", "match_key": "khamrah lattafa", "gender": "",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('newscent', 'perfumesclub');
  assert found = 1, 'one perfume';
  -- A bottle and its refill, both of 100 ml.
  perform save_page(p.id, '[
    {"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "bottle", "contents": null,
     "price_cents": 2663, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 100, "offer_type": "refill", "contents": null,
     "price_cents": 2000, "in_stock": true}]', true, 'Lattafa', 'Khamrah')
    from shop_products p where p.shop_id = 'perfumesclub';
  assert (select array_agg(offer_type::text || ' ' || shop_name order by price_cents)
    = '{"refill Perfume''s Club","bottle Perfume''s Club"}'
    from perfume_offers where perfume_id = perfume), 'its offers';
end $$;
