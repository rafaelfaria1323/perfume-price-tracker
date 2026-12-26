-- The sixth shop: delivery free from 250 €, and perfumes it orders only once
-- they are bought, which say so wherever their price is shown.
do $$
declare
  page bigint;
  me constant uuid := '00000000-0000-0000-0000-00000000000a';
  offers_read constant jsonb := '[
    {"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "bottle", "contents": null, "price_cents": 24999, "in_stock": true, "pre_order": true},
    {"sku": "2", "gtin": null, "size_ml": 50, "offer_type": "bottle", "contents": null, "price_cents": 25000, "in_stock": true}]';
begin
  assert claim_fetch('liberty') = 0, 'it has its own turn';
  perform save_catalogue('liberty', '[
    {"url": "https://libertynicheboutique.com/products/guidance", "title": "Amouage Guidance",
     "match_key": "amouage guidance", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select id into strict page from shop_products;
  perform save_page(page, offers_read, true, 'Amouage', 'Guidance');
  assert (select array_agg(total_cents order by size_ml) from perfume_offers) = '{25000,25844}';
  assert (select array_agg(pre_order order by size_ml) from perfume_offers) = '{f,t}',
    'a shop that does not say it has it';

  insert into auth.users (id) values (me);
  insert into follows (user_id, perfume_id, size_ml, target_cents) select me, id, 100, 26000 from perfumes;
  perform make_alerts();
  insert into push_devices (endpoint, p256dh, auth, language, app, user_id)
    values ('https://web.push.apple.com/abc', 'k', 'a', 'pt', 'https://app.example', me);
  assert (select pre_order from pending_pushes()), 'the notification';
  perform set_config('test.uid', me::text, true);
  assert (select lowest_pre_order from my_follows), 'the followed';
  assert (select pre_order from my_alerts), 'the alert';
  assert (select not lowest_pre_order from search_perfumes('guidance')), 'the search, of the 50 ml';
  update offers set in_stock = false where size_ml = 50;
  assert (select lowest_pre_order from search_perfumes('guidance')), 'the search, of the 100 ml';

  -- At one price, the one the shop has, whichever was read first: the others'
  -- ids are lower.
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "bottle", "contents": null, "price_cents": 20000, "in_stock": true, "pre_order": true},
    {"sku": "3", "gtin": null, "size_ml": 100, "offer_type": "bottle", "contents": null, "price_cents": 20000, "in_stock": true}]',
    true, 'Amouage', 'Guidance');
  assert (select not lowest_pre_order from search_perfumes('guidance')), 'the search, in stock';
  assert (select not lowest_pre_order from my_follows), 'the followed, in stock';
  perform make_alerts();
  assert (select not pre_order from my_alerts where total_cents = 20845), 'the alert, in stock';

  -- It arrived.
  perform save_page(page, offers_read #- '{0,pre_order}', true, 'Amouage', 'Guidance');
  assert not exists (select from perfume_offers where pre_order), 'in the shop now';
end $$;
-- Made again for their new column: still only for whom they were.
do $$ begin
  assert has_function_privilege('authenticated', 'search_perfumes(text, int)', 'execute')
    and not has_function_privilege('anon', 'search_perfumes(text, int)', 'execute')
    and has_function_privilege('service_role', 'pending_pushes()', 'execute')
    and not has_function_privilege('authenticated', 'pending_pushes()', 'execute')
    and not has_function_privilege('anon', 'pending_pushes()', 'execute');
end $$;
