-- Prices are shown, ranked, followed and alerted without delivery (Rafael,
-- 2026-12-26): what it costs depends on the address, and a wrong amount is
-- worse than none. With no cost known, everything compares the price alone. The
-- columns stay for copies of the app that still ask for them. What each shop
-- charged when it was read is in docs/sources.md.
update public.shops
  set delivery_cents = null, free_delivery_from_cents = null, delivery_checked_on = null
  where delivery_checked_on is not null
    or delivery_cents is not null or free_delivery_from_cents is not null;

-- The alerts so far become the price they were made at. Left as they were, the
-- same price would look like a lower one and be told again.
update public.alerts a set delivery_known = false, total_cents = h.price_cents
  from (
    select distinct on (made.id) made.id, p.price_cents
    from public.alerts made
    join public.price_points p on p.offer_id = made.offer_id and p.observed_at <= made.created_at
    where made.delivery_known
    order by made.id, p.observed_at desc, p.id desc
  ) h
  where a.id = h.id;
