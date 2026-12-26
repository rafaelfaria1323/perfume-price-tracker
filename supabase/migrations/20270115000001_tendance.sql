-- One more shop, a French one with Portuguese pages (docs/sources.md). No
-- delivery cost, like the others since 20270107000001.
insert into public.shops (id, name) values ('tendance', 'Tendance Parfums');
insert into public.fetch_state (source) values ('tendance');

-- One request, its sitemap; the other calls of the hour find it done.
select cron.schedule('list-tendance', '*/5 2 * * 5', $$select public.ask_list('tendance')$$);
