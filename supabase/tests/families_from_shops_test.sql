-- The scent family the shops write fills in for Scento's.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a');
do $$
declare
  listed jsonb := '[
    {"url": "https://parfumgroup.de/products/a", "title": "Aa", "match_key": "aa", "gender": "",
      "concentration": "parfum", "offer_type": "bottle", "family": "Wood & Root"},
    {"url": "https://parfumgroup.de/products/b", "title": "Bb", "match_key": "bb", "gender": "",
      "concentration": "parfum", "offer_type": "bottle"}]';
begin
  assert save_catalogue('parfumgroup', listed) = 2;
  assert (select scent_family(p) = 'Wood & Root' from perfumes p where name = 'Aa');
  assert (select scent_family(p) is null from perfumes p where name = 'Bb');

  -- A product already known gets it too, and keeps it when a list leaves it out.
  assert save_catalogue('parfumgroup', jsonb_set(listed, '{1,family}', '"Leder"') #- '{0,family}') = 0;
  assert (select scent_family(p) = 'Wood & Root' from perfumes p where name = 'Aa');
  assert (select scent_family(p) = 'Leder' from perfumes p where name = 'Bb');

  -- What most shops say; a shop that says nothing does not count.
  insert into shop_products (shop_id, url, title, offer_type, perfume_id, family)
    select v.shop, 'https://' || v.shop, 'Aa', 'bottle', p.id, v.family
    from perfumes p, (values ('acque', 'Petal Garden'), ('myorigines', 'Petal Garden'),
      ('primor', null), ('pc', null), ('liberty', null)) v(shop, family)
    where p.name = 'Aa';
  assert (select scent_family(p) = 'Petal Garden' from perfumes p where name = 'Aa');

  -- Each shop once, however many of its products say it.
  insert into shop_products (shop_id, url, title, offer_type, perfume_id, family)
    select 'parfumgroup', 'https://parfumgroup.de/products/a' || n, 'Aa', 'tester', p.id, 'Wood & Root'
    from perfumes p, generate_series(1, 5) n where p.name = 'Aa';
  assert (select scent_family(p) = 'Petal Garden' from perfumes p where name = 'Aa');
  -- As many for each: not the vague one.
  update shop_products set family = 'Aromatic' where shop_id in ('acque', 'myorigines');
  update shop_products set family = 'Wood & Root' where shop_id = 'pc';
  assert (select scent_family(p) = 'Wood & Root' from perfumes p where name = 'Aa');
  update shop_products set family = 'Petal Garden' where shop_id in ('acque', 'myorigines');
  update shop_products set family = null where shop_id = 'pc';

  -- The same in the three lists.
  insert into offers (shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
    select id, 'a', 50, 'bottle', 5000, true, now() from shop_products where shop_id = 'acque';
  insert into follows (user_id, perfume_id, target_cents)
    select '00000000-0000-0000-0000-00000000000a', id, 6000 from perfumes where name = 'Aa';
  assert make_alerts() = 1;
  assert (select family = 'Petal Garden' from search_perfumes('aa'));
  assert (select family = 'Petal Garden' from my_follows);
  assert (select family = 'Petal Garden' from my_alerts);

  -- Scento knows better, but only when it says a family.
  update perfumes set info = '{"family": null}' where name = 'Aa';
  assert (select scent_family(p) = 'Petal Garden' from perfumes p where name = 'Aa');
  update perfumes set info = '{"family": "Oud Court"}' where name = 'Aa';
  assert (select scent_family(p) = 'Oud Court' from perfumes p where name = 'Aa');
end $$;
do $$ begin
  assert not has_function_privilege('anon', 'scent_family(perfumes)', 'execute');
  assert has_function_privilege('authenticated', 'scent_family(perfumes)', 'execute');
  assert not has_table_privilege('authenticated', 'shop_products', 'update');
end $$;
