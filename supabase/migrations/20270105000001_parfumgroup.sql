-- An eighth shop, German, with 2,700 perfumes (docs/sources.md). Delivery to
-- Portugal as Rafael saw it at the checkout; no amount makes it free.
insert into public.shops (id, name, delivery_cents, delivery_checked_on)
  values ('parfumgroup', 'ParfumGroup', 1690, '2026-12-26');
insert into public.fetch_state (source) values ('parfumgroup');

-- Every day has its list at 3: Sunday's takes a minute, so this one is next.
select cron.schedule('list-parfumgroup', '*/5 4 * * 0', $$select public.ask_list('parfumgroup')$$);
