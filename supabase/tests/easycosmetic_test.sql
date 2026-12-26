-- The fifteenth shop: its own turn, one perfume with the others, and the same
-- perfume at two of its addresses.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('easycosmetic') = 0, 'its own turn';
  perform save_catalogue('druni', '[
    {"url": "https://www.druni.pt/sauvage-dior-eau-de-parfum-para-homem",
     "title": "Dior Sauvage", "match_key": "dior sauvage", "gender": "m",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  perform save_catalogue('easycosmetic', '[
    {"url": "https://www.easycosmetic.de/dior/sauvage/dior-sauvage-edp-vapo.aspx",
     "title": "Dior Sauvage", "match_key": "dior sauvage", "gender": null,
     "concentration": "eau de parfum", "offer_type": "bottle"},
    {"url": "https://www.easycosmetic.de/dior/sauvage/dior-sauvage-refill-eau-de-parfum.aspx",
     "title": "Dior Sauvage", "match_key": "dior sauvage", "gender": null,
     "concentration": "eau de parfum", "offer_type": "refill"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('druni', 'easycosmetic');
  assert found = 1, 'one perfume';
  perform save_page(p.id, '[
    {"sku": "58372", "gtin": "3348901428545", "size_ml": 200, "offer_type": "bottle", "contents": null,
     "price_cents": 17399, "in_stock": true}]', true, 'Dior', 'Sauvage')
    from shop_products p where p.shop_id = 'easycosmetic' and p.offer_type = 'bottle';
  perform save_page(p.id, '[
    {"sku": "84447", "gtin": "3348901608077", "size_ml": 300, "offer_type": "refill", "contents": null,
     "price_cents": 23799, "in_stock": true}]', true, 'Dior', 'Sauvage')
    from shop_products p where p.shop_id = 'easycosmetic' and p.offer_type = 'refill';
  assert (select array_agg(size_ml || ' ' || offer_type || ' ' || shop_name order by price_cents)
    = '{"200 bottle easyCosmetic","300 refill easyCosmetic"}'
    from perfume_offers where perfume_id = perfume), 'its offers';
end $$;
