-- One more shop: the Portuguese site of a Spanish chain (docs/sources.md). No
-- delivery cost, like the others since 20270107000001.
insert into public.shops (id, name) values ('druni', 'Druni');
insert into public.fetch_state (source) values ('druni');

-- One request, its sitemap; the other calls of the hour find it done.
select cron.schedule('list-druni', '*/5 2 * * 2', $$select public.ask_list('druni')$$);
