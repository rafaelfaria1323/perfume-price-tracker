-- Alerts on the phone (Web Push). The key pair is in Vault, made by the first
-- deploy (tool/save_vault.sh); devices subscribe with the public one.

create table public.push_devices (
  -- The push service's address of this device. The function writes to it, so
  -- it must be a browser maker's.
  endpoint text primary key check (endpoint ~ ('^https://(fcm\.googleapis\.com|'
    || 'updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/')),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The browser's encryption keys.
  p256dh text not null,
  auth text not null,
  language text not null check (language in ('pt', 'en')),
  -- Where the app was opened: a tap goes back there.
  app text not null check (app ~ '^https?://[^/]+$'),
  created_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices (user_id);
alter table public.push_devices enable row level security;
create policy "their own" on public.push_devices for select to authenticated
  using (user_id = (select auth.uid()));
create policy "remove their own" on public.push_devices for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.push_devices to authenticated;

-- A device belongs to whoever signed in on it last.
create function public.save_push_device(endpoint text, p256dh text, auth text, language text, app text)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.push_devices as d (endpoint, user_id, p256dh, auth, language, app)
    values (save_push_device.endpoint, (select auth.uid()), save_push_device.p256dh,
      save_push_device.auth, save_push_device.language, save_push_device.app)
    on conflict on constraint push_devices_pkey do update set user_id = excluded.user_id,
      p256dh = excluded.p256dh, auth = excluded.auth, language = excluded.language, app = excluded.app
$$;

create function public.push_key() returns text
language sql stable security definer
set search_path = ''
as $$ select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key' $$;

-- Of the last day, not sent yet and still true, once per device.
create function public.pending_pushes()
returns table (alert bigint, perfume bigint, brand text, name text, gender text, concentration text,
  offer_type public.offer_type,
  size_ml int, shop text, total_cents int, delivery_known boolean,
  endpoint text, p256dh text, auth text, language text, app text)
language sql stable security definer
set search_path = ''
as $$
  select a.id, o.perfume_id, p.brand, p.name, p.gender, p.concentration, o.offer_type, o.size_ml, o.shop_name,
    a.total_cents, a.delivery_known, d.endpoint, d.p256dh, d.auth, d.language, d.app
  from public.alerts a
  join public.perfume_offers o on o.offer_id = a.offer_id
  join public.perfumes p on p.id = o.perfume_id
  join public.push_devices d on d.user_id = a.user_id
  where a.pushed_at is null and a.created_at > now() - interval '1 day'
    and o.in_stock and coalesce(o.total_cents, o.price_cents) <= a.total_cents
  order by a.id, d.created_at
$$;

revoke all on function public.save_push_device(text, text, text, text, text), public.push_key(),
  public.pending_pushes() from public, anon, authenticated;
grant execute on function public.save_push_device(text, text, text, text, text), public.push_key()
  to authenticated;
grant execute on function public.pending_pushes() to service_role;

-- After the alerts of 8:05; what could not be sent is tried twice more.
select cron.schedule('push', '10-30/10 8 * * *',
  $$select public.ask_function('push', '{}') where exists (select from public.pending_pushes())$$);
