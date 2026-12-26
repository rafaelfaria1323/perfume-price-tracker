-- One more shop, a German one (docs/sources.md). No delivery cost, like the
-- others since 20270107000001.
insert into public.shops (id, name) values ('easycosmetic', 'easyCosmetic');
insert into public.fetch_state (source) values ('easycosmetic');

-- One request, its sitemap; the other calls of the hour find it done.
select cron.schedule('list-easycosmetic', '*/5 2 * * 3', $$select public.ask_list('easycosmetic')$$);
