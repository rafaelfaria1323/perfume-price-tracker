insert into perfumes (id, name, concentration, match_key) overriding system value values (1, 'X', 'parfum', 'x');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value
  values (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'bottle', 1);

-- One request at a time per source.
do $$ declare wait int; begin
  assert claim_fetch('primor') = 0, 'free';
  assert claim_fetch('primor') > 0, 'busy while the first runs';
  assert claim_fetch('pc') = 0, 'the other shop is not affected';
  perform release_fetch('primor');
  wait := claim_fetch('primor');
  assert wait between 5000 and 6000, 'six seconds after the end, got ' || wait;
  update fetch_state set free_at = clock_timestamp() where source = 'primor';
  assert claim_fetch('primor') = 0, 'free again';
end $$;

-- A pause lasts 24 hours and forgets robots.txt.
do $$ begin
  update fetch_state set robots = 'x', robots_at = now() where source = 'pc';
  perform pause_source('pc', 'HTTP 403');
  perform release_fetch('pc');
  assert claim_fetch('pc') = -1, 'paused';
  assert (select paused_until between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
          and robots is null and pause_reason = 'HTTP 403' from fetch_state where source = 'pc');
  update fetch_state set paused_until = clock_timestamp() - interval '1 second',
    free_at = clock_timestamp() where source = 'pc';
  assert claim_fetch('pc') = 0, 'the pause ended';
end $$;

do $$ begin
  perform claim_fetch('elsewhere');
  assert false, 'an unknown source was accepted';
exception when no_data_found then null;
end $$;

-- Each page is read once, however many people open it.
do $$ begin
  assert claim_product(1) = 'read', 'never read';
  assert claim_product(1) = 'reading', 'someone is reading it';
  update shop_products set claimed_at = now() - interval '3 minutes';
  assert claim_product(1) = 'read', 'that reader died';
  update shop_products set claimed_at = now() - interval '3 minutes', retry_at = now() + interval '1 hour';
  assert claim_product(1) = 'fresh', 'read less than 6 hours ago';
  update shop_products set failed = true;
  assert claim_product(1) = 'failed', 'and it had failed';
  -- A pause is told every time, not only to the first who asks.
  perform pause_source('primor', 'HTTP 403');
  assert claim_product(1) = 'paused';
  update shop_products set retry_at = now() - interval '1 minute';
  assert claim_product(1) = 'paused' and claim_product(1) = 'paused';
  update shop_products set failed = false, retry_at = now() + interval '1 hour';
  assert claim_product(1) = 'fresh', 'read just before the pause';
  update fetch_state set paused_until = null;
  update shop_products set retry_at = now() - interval '1 minute';
  assert claim_product(1) = 'read', 'old enough';
  assert claim_product(99) is null, 'no such page';
end $$;

-- Only the Edge Functions.
set local role authenticated;
do $$
declare statement text;
begin
  foreach statement in array array[
    'select claim_fetch(''primor'')', 'select release_fetch(''primor'')',
    'select pause_source(''primor'', ''x'')', 'select claim_product(1)', 'select * from fetch_state'
  ] loop
    begin
      execute statement;
      assert false, 'a user could run: ' || statement;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
set local role service_role;
select claim_fetch('primor'), claim_product(1);
select * from fetch_state;
reset role;
