-- The sixteenth shop: its own turn, one perfume with the others, and a page
-- that holds bottles and their refill.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('tendance') = 0, 'its own turn';
  perform save_catalogue('druni', '[
    {"url": "https://www.druni.pt/terre-hermes-hermes-eau-toilette-homem",
     "title": "Hermes Terre Dhermes", "match_key": "dhermes hermes terre", "gender": "m",
     "concentration": "eau de toilette", "offer_type": "bottle"}]');
  perform save_catalogue('tendance', '[
    {"url": "https://www.tendance-parfums.com/pt/terre-d-hermes-eau-de-toilette-recarga-hermes.html",
     "title": "Hermes Terre Dhermes", "match_key": "dhermes hermes terre", "gender": "",
     "concentration": "eau de toilette", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('druni', 'tendance');
  assert found = 1, 'one perfume';
  perform save_page(p.id, '[
    {"sku": "471-18-012", "gtin": "3346130009672", "size_ml": 125, "offer_type": "refill", "contents": null,
     "price_cents": 8300, "in_stock": true},
    {"sku": "471-18-035", "gtin": "3346130009610", "size_ml": 50, "offer_type": "bottle", "contents": null,
     "price_cents": 6050, "in_stock": true}]', true, 'Hermès', 'Terre d''Hermès')
    from shop_products p where p.shop_id = 'tendance';
  assert (select array_agg(size_ml || ' ' || offer_type || ' ' || shop_name order by price_cents)
    = '{"50 bottle Tendance Parfums","125 refill Tendance Parfums"}'
    from perfume_offers where perfume_id = perfume), 'its offers';
end $$;
