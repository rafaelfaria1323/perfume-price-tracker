-- A third shop, mostly testers (docs/sources.md). Its 5 €, free from 79.99 €,
-- is for Italy: what delivery to Portugal costs is not known, and shown so.
insert into public.shops (id, name) values ('cheprofumo', 'Che Profumo');
insert into public.fetch_state (source) values ('cheprofumo');

comment on column public.offers.contents is
  'What a gift set holds, when the page says it; ''no cap'' for a bottle without one.';

-- Two more names with two spellings (naming.ts); the rest is as it was.
create or replace function public.search_perfumes(q text, max int default 30)
returns table (id bigint, brand text, name text, gender text, concentration text,
  lowest_cents int, lowest_type public.offer_type, lowest_size_ml int, lowest_delivery_known boolean,
  lowest_checked_at timestamptz)
language sql stable
set search_path = ''
as $$
  with written as (
    select public.squash(w) as word
    from regexp_split_to_table(coalesce(q, ''), '\s+') w
  ), words as (
    select case when word = 'one' and exists (select from written where word = 'million') then '1'
      else case word when 'edp' then 'eaudeparfum' when 'edt' then 'eaudetoilette'
      when 'edc' then 'eaudecologne' when 'bulgari' then 'bvlgari' else word end end as word
    from written
    where word not in ('', 'and')
      and not (word = 'paco' and exists (select from written where word = 'rabanne'))
      and not (word in ('giorgio', 'emporio') and exists (select from written where word = 'armani'))
      and not (word = 'thierry' and exists (select from written where word = 'mugler'))
  )
  select p.id, p.brand, p.name, p.gender, p.concentration,
    l.cents, l.offer_type, l.size_ml, l.delivery_known, l.checked_at
  from public.perfumes p
  left join lateral (
    select coalesce(o.total_cents, o.price_cents) as cents, o.offer_type, o.size_ml,
      o.total_cents is not null as delivery_known, o.checked_at
    from public.perfume_offers o
    where o.perfume_id = p.id and o.in_stock
    order by 1, o.total_cents is null, o.offer_id
    limit 1
  ) l on true
  where exists (select from words)
    and not exists (select from words where p.search_key not like '%' || word || '%')
  order by extensions.similarity(p.search_key, public.squash(q)) desc, p.name, p.id
  limit least(greatest(max, 1), 100)
$$;

select cron.schedule('list-cheprofumo', '*/5 3 * * 5', $$select public.ask_list('cheprofumo')$$);
