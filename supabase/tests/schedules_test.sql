insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a');
insert into perfumes (id, name, concentration, match_key) overriding system value values
  (1, 'A', 'parfum', 'a'), (2, 'B', 'parfum', 'b'), (3, 'C', 'parfum', 'c'), (4, 'D', 'parfum', 'd');
insert into shop_products (shop_id, url, title, offer_type, perfume_id, retry_at) values
  ('primor', 'https://pt.primor.eu/1', 'A', 'bottle', 1, now() - interval '1 hour'),
  ('primor', 'https://pt.primor.eu/2', 'B', 'bottle', 2, now() + interval '1 hour'),
  ('pc', 'https://www.perfumesecompanhia.pt/2', 'B', 'bottle', 2, null),
  ('primor', 'https://pt.primor.eu/3', 'C', 'bottle', 3, null),
  ('primor', 'https://pt.primor.eu/4', 'D', 'bottle', 4, now() + interval '1 hour');

-- Without its address and secret a schedule fails where it can be seen.
do $$ begin
  perform ask_function('refresh', '{}');
  assert false, 'asked nobody';
exception when raise_exception then
  assert sqlerrm like '%Vault%', sqlerrm;
end $$;
select vault.create_secret('https://x.supabase.co', 'project_url'), vault.create_secret('s3cret', 'refresh_secret');

-- Followed and not read in the last hours, the longest ago first.
do $$ begin
  perform ask_followed();
  assert not exists (select from net.calls), 'nobody follows anything';
  insert into follows (user_id, perfume_id)
    select '00000000-0000-0000-0000-00000000000a', id from perfumes where id <> 3;
  assert (select array_agg(p) from followed_due() p) = '{2,1}', 'due';
  perform ask_followed();
  assert (select url = 'https://x.supabase.co/functions/v1/refresh' and body = '{"followed": true}'
    and headers ->> 'x-refresh-secret' = 's3cret' from net.calls);
  perform pause_source('pc', 'HTTP 403');
  assert (select array_agg(p) from followed_due() p) = '{1}', 'a paused shop is left alone';
end $$;

-- A shop's list goes on where it stopped, until it was read to its end.
do $$ begin
  delete from net.calls;
  perform ask_list('primor');
  assert (select body from net.calls) = '{"from": 0, "catalogue": "primor"}';
  perform save_list_progress('primor', 240);
  delete from net.calls;
  perform ask_list('primor');
  assert (select body ->> 'from' from net.calls) = '240';
  perform save_list_progress('primor', null);
  delete from net.calls;
  perform ask_list('primor');
  assert not exists (select from net.calls), 'read';
  update shops set list_read_at = now() - interval '7 days';
  perform ask_list('primor');
  assert (select body ->> 'from' from net.calls) = '0', 'a week later, from the start';
  -- Broken off, and nobody went on that day.
  perform save_list_progress('primor', 480);
  update shops set list_from_at = now() - interval '7 days';
  delete from net.calls;
  perform ask_list('primor');
  assert (select body ->> 'from' from net.calls) = '0', 'broken off last week, from the start';
end $$;

do $$ begin
  assert (select array_agg(jobname order by jobname) from cron.job where jobname <> 'push')
    = '{alerts,followed,list-acque,list-arabicparfums,list-beautytheshop,list-cheprofumo,list-douglas,list-druni,list-easycosmetic,list-incenza,list-liberty,list-myorigines,list-newscent,list-parfumdreams,list-parfumgroup,list-pc,list-perfumesclub,list-primor,list-scentamor,list-tendance}';
  assert (select count(distinct schedule) = 18 and count(*) = 18
      and bool_and(command = format('select public.ask_list(''%s'')', substr(jobname, 6)))
    from cron.job where jobname like 'list-%'), 'each its own hour, and Almacén, switched off, none';
  assert not has_function_privilege('authenticated', 'ask_function(text, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'ask_followed()', 'execute')
    and not has_function_privilege('anon', 'ask_list(text)', 'execute')
    and not has_function_privilege('authenticated', 'followed_due()', 'execute')
    and not has_function_privilege('authenticated', 'save_list_progress(text, int)', 'execute');
end $$;
