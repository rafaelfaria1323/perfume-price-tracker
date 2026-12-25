-- How requests to one source are kept apart: whoever wants to make one asks
-- for the turn, and gives it back when the answer has been read.

create table public.fetch_state (
  source text primary key,
  -- When the next request may start; while one runs, the latest it can end.
  free_at timestamptz not null default now(),
  paused_until timestamptz,
  pause_reason text,
  robots text,
  robots_at timestamptz,
  requests_today int not null default 0,
  requests_on date not null default current_date
);
insert into public.fetch_state (source) values ('primor'), ('pc'), ('scento');
alter table public.fetch_state enable row level security;

alter table public.shop_products
  add column claimed_at timestamptz,
  -- Not to be read before.
  add column retry_at timestamptz,
  -- The last reading did not get everything; the offers say how old they are.
  add column failed boolean not null default false;

-- 0: go ahead. More: wait that many milliseconds and ask again. -1: paused.
create function public.claim_fetch(source text) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  state public.fetch_state;
  right_now timestamptz;
begin
  select * into strict state from public.fetch_state s
    where s.source = claim_fetch.source for update;
  right_now := clock_timestamp();
  if state.paused_until > right_now then return -1; end if;
  if state.free_at > right_now then
    return ceil(extract(epoch from state.free_at - right_now) * 1000);
  end if;
  update public.fetch_state s set
    -- A request takes 20 s at most; a function that died frees the turn then.
    free_at = right_now + interval '30 seconds',
    requests_today = case when s.requests_on = current_date then s.requests_today else 0 end + 1,
    requests_on = current_date
    where s.source = claim_fetch.source;
  return 0;
end $$;

create function public.release_fetch(source text) returns void
language sql security definer
set search_path = ''
as $$
  update public.fetch_state s set free_at = clock_timestamp() + interval '6 seconds'
    where s.source = release_fetch.source
$$;

-- The rules may have changed when a site refuses us, so robots.txt is read
-- again after the pause.
create function public.pause_source(source text, reason text) returns void
language sql security definer
set search_path = ''
as $$
  update public.fetch_state s set paused_until = clock_timestamp() + interval '24 hours',
      pause_reason = reason, robots = null, robots_at = null
    where s.source = pause_source.source
$$;

-- 'read' for the one caller that should read this page now. The others learn
-- what they are looking at: 'fresh', 'failed', 'paused' or 'reading'.
create function public.claim_product(product bigint) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  page public.shop_products;
  right_now timestamptz;
begin
  select * into page from public.shop_products where id = product for update;
  if not found then return null; end if;
  right_now := clock_timestamp();
  if page.retry_at > right_now and not page.failed then return 'fresh'; end if;
  if exists (select from public.fetch_state s
      where s.source = page.shop_id and s.paused_until > right_now) then
    return 'paused';
  end if;
  if page.retry_at > right_now then return 'failed'; end if;
  if page.claimed_at > right_now - interval '2 minutes' then return 'reading'; end if;
  update public.shop_products set claimed_at = right_now where id = product;
  return 'read';
end $$;

revoke all on public.fetch_state from anon, authenticated;
revoke all on function public.claim_fetch(text), public.release_fetch(text),
  public.pause_source(text, text), public.claim_product(bigint) from public, anon, authenticated;
grant execute on function public.claim_fetch(text), public.release_fetch(text),
  public.pause_source(text, text), public.claim_product(bigint) to service_role;
