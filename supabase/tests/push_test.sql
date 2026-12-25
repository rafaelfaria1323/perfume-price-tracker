insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into perfumes (id, brand, name, concentration, match_key) overriding system value values (1, 'Dior', 'Un', 'parfum', 'un');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/1', 'Un', 'bottle', 1);
insert into offers (id, shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
  overriding system value values
  (1, 1, 'b80', 80, 'bottle', 9000, true, now()), (2, 1, 't80', 80, 'tester', 7000, true, now()),
  (3, 1, 'b50', 50, 'bottle', 6000, false, now()), (4, 1, 'b30', 30, 'bottle', 5000, true, now());
insert into alerts (id, user_id, offer_id, total_cents, delivery_known, created_at, pushed_at)
  overriding system value values
  (1, '00000000-0000-0000-0000-00000000000a', 1, 9000, true, now(), null),
  (2, '00000000-0000-0000-0000-00000000000a', 2, 7000, true, now(), now()),
  (3, '00000000-0000-0000-0000-00000000000a', 3, 6000, true, now(), null),
  (4, '00000000-0000-0000-0000-00000000000a', 4, 4000, true, now(), null),
  (5, '00000000-0000-0000-0000-00000000000a', 1, 9000, true, now() - interval '25 hours', null),
  (6, '00000000-0000-0000-0000-00000000000b', 1, 9000, true, now(), null);
select vault.create_secret('BPublic', 'vapid_public_key'), vault.create_secret('private', 'vapid_private_key');

set local role authenticated;
set local test.uid = '00000000-0000-0000-0000-00000000000b';
select save_push_device('https://fcm.googleapis.com/fcm/send/x', 'k', 'a', 'pt', 'https://app.example');
set local test.uid = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert push_key() = 'BPublic';
  -- The phone now belongs to whoever signed in on it last.
  perform save_push_device('https://fcm.googleapis.com/fcm/send/x', 'k2', 'a2', 'en', 'https://app.example');
  assert (select p256dh = 'k2' and language = 'en' from push_devices);
  perform save_push_device('https://web.push.apple.com/abc', 'k', 'a', 'pt', 'https://app.example');
  assert (select count(*) from push_devices) = 2;
  -- The function writes to these addresses: browsers' push services only.
  for i in 1..4 loop
    begin
      perform save_push_device((array['https://evil.example/x', 'http://fcm.googleapis.com/x',
        'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/https://fcm.googleapis.com/'])[i],
        'k', 'a', 'pt', 'https://app.example');
      assert false, 'took address ' || i;
    exception when check_violation then null; end;
  end loop;
  begin
    insert into push_devices (endpoint, p256dh, auth, language, app)
      values ('https://fcm.googleapis.com/y', 'k', 'a', 'pt', 'https://app.example');
    assert false, 'only through the function';
  exception when insufficient_privilege then null; end;
  begin
    perform count(*) from pending_pushes();
    assert false, 'not for users';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Unsent, of today, still true, and to somebody's device.
do $$ begin
  assert (select array_agg(alert || ' ' || language order by language) from pending_pushes()) = '{"1 en","1 pt"}',
    (select string_agg(p::text, ' ') from pending_pushes() p);
  assert (select brand = 'Dior' and name = 'Un' and concentration = 'parfum' and gender = '' and perfume = 1 and offer_type = 'bottle' and size_ml = 80
    and shop = 'Primor' and total_cents = 9000 and delivery_known from pending_pushes() limit 1);
end $$;
set local role authenticated;
delete from push_devices where endpoint like '%apple%';
do $$ begin assert (select count(*) from push_devices) = 1, 'a device is theirs to remove'; end $$;
reset role;
do $$ begin
  assert (select command like '%push%' from cron.job where jobname = 'push');
end $$;
