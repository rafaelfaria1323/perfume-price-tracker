-- One more shop: the Portuguese site of a German chain (docs/sources.md). No
-- delivery cost, like the others since 20270107000001.
insert into public.shops (id, name) values ('douglas', 'Douglas');
insert into public.fetch_state (source) values ('douglas');

-- Its sitemap, then some 20 pages of Chanel's lines: about 12 fit in one call.
select cron.schedule('list-douglas', '*/5 4 * * 2', $$select public.ask_list('douglas')$$);
