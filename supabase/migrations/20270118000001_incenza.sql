-- One more shop, a French one (docs/sources.md). No delivery cost, like the
-- others since 20270107000001.
insert into public.shops (id, name) values ('incenza', 'Incenza');
insert into public.fetch_state (source) values ('incenza');

-- Two requests, its sitemaps; the other calls of the hour find them done.
select cron.schedule('list-incenza', '*/5 2 * * 1', $$select public.ask_list('incenza')$$);
