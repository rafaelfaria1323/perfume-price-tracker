-- A fifth shop: new bottles without their box, and normal ones
-- (docs/sources.md). Delivery to Portugal as Rafael read it at its checkout;
-- whether a large order goes free is not known.
insert into public.shops (id, name, delivery_cents, delivery_checked_on)
  values ('acque', 'Acque Profumeria', 2000, '2026-12-25');
insert into public.fetch_state (source) values ('acque');

select cron.schedule('list-acque', '*/5 3 * * 2', $$select public.ask_list('acque')$$);
