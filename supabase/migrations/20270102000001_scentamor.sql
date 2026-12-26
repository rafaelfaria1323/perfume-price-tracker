-- A seventh shop: Mind Games and a hundred more niche houses
-- (docs/sources.md). Delivery to Portugal as its delivery page says it.
insert into public.shops (id, name, delivery_cents, free_delivery_from_cents, delivery_checked_on)
  values ('scentamor', 'Scentamor', 1290, 25000, '2026-12-26');
insert into public.fetch_state (source) values ('scentamor');

select cron.schedule('list-scentamor', '*/5 3 * * 0', $$select public.ask_list('scentamor')$$);
