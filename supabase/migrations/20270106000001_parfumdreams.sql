-- A ninth shop, German with a Portuguese site (docs/sources.md). Delivery as
-- the foot of its pages says.
insert into public.shops (id, name, delivery_cents, free_delivery_from_cents, delivery_checked_on)
  values ('parfumdreams', 'Parfumdreams', 595, 4900, '2026-12-26');
insert into public.fetch_state (source) values ('parfumdreams');

-- The second list of a Monday: Primor's, at 3, takes seconds.
select cron.schedule('list-parfumdreams', '*/5 4 * * 1', $$select public.ask_list('parfumdreams')$$);
