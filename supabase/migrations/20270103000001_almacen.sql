-- The eighth shop, for its testers. 16 € to Portugal, also with 150 € in the
-- basket: no amount is known above which it would be free.
insert into public.shops (id, name, delivery_cents, delivery_checked_on)
  values ('almacen', 'Almacén de Perfumes', 1600, '2026-12-26');
insert into public.fetch_state (source) values ('almacen');

-- Every day of the week has its shop at 03:00: this one comes an hour later.
select cron.schedule('list-almacen', '*/5 4 * * 0', $$select public.ask_list('almacen')$$);
