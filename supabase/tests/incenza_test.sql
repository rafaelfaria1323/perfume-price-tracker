-- The eighteenth shop: its own turn, one perfume with the others, and every
-- size from one page.
do $$
declare perfume bigint; found integer; page bigint;
begin
  assert claim_fetch('incenza') = 0, 'its own turn';
  perform save_catalogue('scentamor', '[
    {"url": "https://www.scentamor.de/products/terre", "title": "Hermes Terre Dhermes",
     "match_key": "dhermes hermes terre", "gender": "m", "concentration": "eau de toilette", "offer_type": "bottle"}]');
  perform save_catalogue('incenza', '[
    {"url": "https://www.incenza.com/parfums/parfum-hermes/29199-terre-d-hermes-eau-de-toilette.html",
     "title": "Hermes Terre Dhermes", "match_key": "dhermes hermes terre", "gender": "m",
     "concentration": "eau de toilette", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id), max(id) filter (where shop_id = 'incenza')
    into perfume, found, page
    from shop_products where shop_id in ('scentamor', 'incenza');
  assert found = 1, 'one perfume';
  perform save_page(page, '[
    {"sku": "7043", "gtin": null, "size_ml": 100, "offer_type": "bottle", "price_cents": 7808,
     "in_stock": true, "contents": null},
    {"sku": "15201", "gtin": null, "size_ml": 125, "offer_type": "refill", "price_cents": 7500,
     "in_stock": true, "contents": null}]', true, 'Hermès', 'Terre Dhermes');
  assert (select array_agg(size_ml || ' ' || offer_type || ' ' || shop_name order by price_cents)
    = '{"125 refill Incenza","100 bottle Incenza"}'
    from perfume_offers where perfume_id = perfume), 'the bottle and its refill';
end $$;
