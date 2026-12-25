-- The fourth shop: delivery 4.95 €, free from 59 €, and its own turn.
do $$
declare page bigint;
begin
  assert claim_fetch('myorigines') = 0, 'it has its own turn';
  perform save_catalogue('myorigines', '[
    {"url": "https://www.my-origines.com/pt/terre-1.html", "title": "Hermes Terre", "match_key": "hermes terre",
     "gender": "", "concentration": "eau de toilette", "offer_type": "bottle"}]');
  select id into strict page from shop_products;
  perform save_page(page, '[
    {"sku": "30", "gtin": null, "size_ml": 30, "offer_type": "bottle", "contents": null, "price_cents": 5899, "in_stock": true},
    {"sku": "50", "gtin": null, "size_ml": 50, "offer_type": "bottle", "contents": null, "price_cents": 5900, "in_stock": true}]',
    true, 'Hermès', 'Terre');
  assert (select array_agg(total_cents order by size_ml) from perfume_offers) = '{6394,5900}';
end $$;

-- "Yves St Laurent", as the shop writes it, is found.
do $$
begin
  perform save_catalogue('myorigines', '[
    {"url": "https://www.my-origines.com/pt/libre-1.html", "title": "Yves Saint Laurent Libre",
     "match_key": "laurent libre saint yves", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  assert (select count(*) from search_perfumes('Yves St Laurent Libre')) = 1;
  assert (select count(*) from search_perfumes('yves saint laurent')) = 1;
end $$;
