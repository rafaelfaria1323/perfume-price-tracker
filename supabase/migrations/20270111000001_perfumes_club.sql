-- One more shop, Spanish, with its own Portuguese site (docs/sources.md). No
-- delivery cost, like the others since 20270107000001.
insert into public.shops (id, name) values ('perfumesclub', 'Perfume''s Club');
insert into public.fetch_state (source) values ('perfumesclub');

-- A page per house, some 225: about 12 fit in one call.
select cron.schedule('list-perfumesclub', '*/5 0-2 * * 4', $$select public.ask_list('perfumesclub')$$);
