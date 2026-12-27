-- One more shop, a Spanish one with Portuguese pages (docs/sources.md). No
-- delivery cost, like the others since 20270107000001.
insert into public.shops (id, name) values ('beautytheshop', 'Beauty The Shop');
insert into public.fetch_state (source) values ('beautytheshop');

-- One request, its sitemap; the other calls of the hour find it done.
select cron.schedule('list-beautytheshop', '*/5 2 * * 6', $$select public.ask_list('beautytheshop')$$);
