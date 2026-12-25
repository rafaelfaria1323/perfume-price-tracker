-- Read by hand on 2026-12-25 (docs/sources.md). Primor's cost below 25 € is
-- not known: such an offer shows its delivery as unknown.
update public.shops set free_delivery_from_cents = 2500, delivery_checked_on = '2026-12-25'
  where id = 'primor';
update public.shops set delivery_cents = 300, free_delivery_from_cents = 3500,
    delivery_checked_on = '2026-12-25'
  where id = 'pc';
