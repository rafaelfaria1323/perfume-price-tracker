-- The fourteenth shop: its own turn, and one perfume with the others.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('druni') = 0, 'its own turn';
  perform save_catalogue('douglas', '[
    {"url": "https://www.douglas.pt/p/rabanne-one-million-black-eau-de-parfum-1",
     "title": "Rabanne 1 Million Black", "match_key": "1 black million rabanne", "gender": "m",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  perform save_catalogue('druni', '[
    {"url": "https://www.druni.pt/one-million-black-rabanne-eau-de-parfum-para-hombre",
     "title": "Rabanne 1 Million Black", "match_key": "1 black million rabanne", "gender": "m",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('douglas', 'druni');
  assert found = 1, 'one perfume';
  perform save_page(p.id, '[
    {"sku": "1619735", "gtin": "3349668675241", "size_ml": 30, "offer_type": "bottle", "contents": null,
     "price_cents": 3815, "in_stock": true},
    {"sku": "1619733", "gtin": "3349668672967", "size_ml": 100, "offer_type": "bottle", "contents": null,
     "price_cents": 7195, "in_stock": true}]', true, 'Rabanne', '1 Million Black')
    from shop_products p where p.shop_id = 'druni';
  assert (select array_agg(size_ml || ' ' || shop_name order by price_cents)
    = '{"30 Druni","100 Druni"}'
    from perfume_offers where perfume_id = perfume), 'its offers';
end $$;
