-- What happens by itself: followed perfumes every morning, then the alerts,
-- and each shop's list once a week. Times are UTC.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Calls an Edge Function as the schedule. Its address and secret are in Vault,
-- put there by each deploy (tool/save_vault.sh).
create function public.ask_function(name text, body jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  url text := (select decrypted_secret from vault.decrypted_secrets s where s.name = 'project_url');
  secret text := (select decrypted_secret from vault.decrypted_secrets s where s.name = 'refresh_secret');
begin
  if url is null or secret is null then
    raise exception 'project_url or refresh_secret is not in Vault: run Deploy again';
  end if;
  perform net.http_post(
    url := url || '/functions/v1/' || ask_function.name,
    body := ask_function.body,
    headers := jsonb_build_object('content-type', 'application/json', 'x-refresh-secret', secret),
    -- As long as a function may run: it must not lose its caller.
    timeout_milliseconds := 150000);
end $$;

-- Followed perfumes with a page to read, the longest unread first.
create function public.followed_due() returns setof bigint
language sql stable security definer
set search_path = ''
as $$
  select p.perfume_id
  from public.shop_products p
  join public.fetch_state s on s.source = p.shop_id
  where (p.retry_at is null or p.retry_at <= now())
    and (s.paused_until is null or s.paused_until <= now())
    and exists (select from public.follows f where f.perfume_id = p.perfume_id)
  group by p.perfume_id
  order by min(coalesce(p.retry_at, '-infinity')), p.perfume_id
$$;

create function public.ask_followed() returns void
language sql security definer
set search_path = ''
as $$
  select public.ask_function('refresh', '{"followed": true}')
    where exists (select from public.followed_due())
$$;

-- One call reads only part of a long list; the next goes on from there. What
-- was left unfinished on another day starts again.
alter table public.shops
  add column list_from int not null default 0,
  add column list_from_at timestamptz,
  add column list_read_at timestamptz;

create function public.save_list_progress(shop text, next int) returns void
language sql security definer
set search_path = ''
as $$
  update public.shops set list_from = coalesce(next, 0), list_from_at = now(),
      list_read_at = case when next is null then now() else list_read_at end
    where id = shop
$$;

create function public.ask_list(shop text) returns void
language sql security definer
set search_path = ''
as $$
  select public.ask_function('refresh', jsonb_build_object('catalogue', s.id, 'from',
      case when s.list_from_at > now() - interval '1 day' then s.list_from else 0 end))
    from public.shops s
    where s.id = shop and (s.list_read_at is null or s.list_read_at < now() - interval '1 day')
$$;

revoke all on function public.ask_function(text, jsonb), public.followed_due(), public.ask_followed(),
  public.save_list_progress(text, int), public.ask_list(text) from public, anon, authenticated;
grant execute on function public.followed_due(), public.save_list_progress(text, int) to service_role;

select cron.schedule('followed', '*/10 5-7 * * *', 'select public.ask_followed()');
select cron.schedule('alerts', '5 8 * * *', 'select public.make_alerts()');
-- For an hour, so a list that fails is not asked for all day.
select cron.schedule('list-primor', '*/5 3 * * 1', $$select public.ask_list('primor')$$);
select cron.schedule('list-pc', '*/5 3 * * 3', $$select public.ask_list('pc')$$);
