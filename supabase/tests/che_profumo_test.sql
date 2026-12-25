-- The third shop: its delivery is unknown, never free, and its spellings are found.
do $$
declare
  page bigint;
  found record;
begin
  assert claim_fetch('cheprofumo') = 0, 'it has its own turn';
  perform save_catalogue('cheprofumo', '[
    {"url": "https://www.cheprofumo.com/products/omnia", "title": "Bvlgari Omnia", "match_key": "bvlgari omnia",
     "gender": "w", "concentration": "eau de toilette", "offer_type": "tester"},
    {"url": "https://www.cheprofumo.com/products/angel", "title": "Mugler Angel", "match_key": "angel mugler",
     "gender": "w", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select id into strict page from shop_products where url like '%/omnia';
  perform save_page(page, '[{"sku": "1", "gtin": null, "size_ml": 65, "offer_type": "tester",
    "contents": "no cap", "price_cents": 8000, "in_stock": true}]', true, 'Bvlgari', 'Omnia');

  select * into strict found from perfume_offers;
  assert found.shop_name = 'Che Profumo' and found.contents = 'no cap'
    and found.delivery_cents is null and found.total_cents is null, found::text;
  select * into strict found from search_perfumes('Bulgari omnia');
  assert found.lowest_cents = 8000 and not found.lowest_delivery_known, found::text;
  assert (select count(*) from search_perfumes('thierry mugler angel')) = 1;
  assert (select count(*) from search_perfumes('thierry')) = 0, 'thierry alone is a word like any other';
end $$;
