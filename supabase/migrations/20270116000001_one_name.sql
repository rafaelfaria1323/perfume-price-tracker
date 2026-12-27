-- The same perfume under several names ("Hermes Presente Terre Dhermes",
-- "Roja Parfums Apex", "Cool Water For Men" and "Cool Water Man") becomes one:
-- the rules of _shared/naming.ts, for the names saved before them.

-- As before, and a key that ends in "|m" or "|w" comes from a name that says
-- whom it is for. "Cool Water For Men" is joined with a "Cool Water" only where
-- a shop files that under men: one filed under nothing may be the other's.
create or replace function public.save_catalogue(shop text, products jsonb) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  item record;
  target public.perfumes;
  added int := 0;
begin
  perform pg_advisory_xact_lock(1);
  for item in
    select distinct on (p.url) p.*, s.id as known, split_part(p.match_key, '|', 1) as plain_key
    from jsonb_to_recordset(products) as p(url text, title text, match_key text,
      gender text, concentration text, offer_type public.offer_type, family text)
    left join public.shop_products s on s.url = p.url
    order by p.url
  loop
    if item.known is not null then
      update public.shop_products set last_listed_at = now(), family = coalesce(item.family, family)
        where id = item.known;
      continue;
    end if;
    select p.* into target from public.perfumes p
      where p.concentration = item.concentration
        and (p.match_key = item.match_key
            and (p.gender in ('', item.gender) or item.gender = '' and not exists (
              select from public.perfumes other
              where other.match_key in (p.match_key, p.match_key || '|m', p.match_key || '|w')
                and other.concentration = p.concentration
                and other.gender <> p.gender))
          or p.match_key in (item.plain_key, item.plain_key || '|' || item.gender)
            and p.gender = item.gender and item.gender <> '')
      order by p.gender = item.gender desc, p.match_key = item.match_key desc limit 1;
    if target.id is null then
      insert into public.perfumes (name, match_key, gender, concentration)
        values (item.title, item.match_key, item.gender, item.concentration)
        returning * into target;
    elsif target.gender = '' and item.gender <> '' then
      update public.perfumes set gender = item.gender where id = target.id;
    end if;
    insert into public.shop_products (shop_id, url, title, offer_type, perfume_id, family)
      values (shop, item.url, item.title, item.offer_type, target.id, item.family);
    added := added + 1;
  end loop;
  return added;
end $$;

-- Never in the middle of a list or a page being saved.
select pg_advisory_xact_lock(1);

create function pg_temp.tidy(title text, is_set boolean) returns text language plpgsql immutable as $$
begin
  title := regexp_replace(title, ' (caixa de (oferta|brinde)|set de regalo)(?![a-z0-9])', '', 'gi');
  if is_set then
    title := regexp_replace(title,
      ' ((em|de|para) )*(oferta|presente|regalo)( de (ferias|primavera))?(?![a-z0-9])', '', 'gi');
    title := regexp_replace(title, ' (de natal|(para )?(o )?dia do pai)(?![a-z0-9])', '', 'gi');
    title := regexp_replace(title, '^armani armani(?![a-z0-9])', 'Armani', 'i');
  end if;
  title := regexp_replace(title, ' unissexo?(?![a-z0-9])', '', 'gi');
  title := regexp_replace(title, '^mont blanc(?![a-z0-9])', 'Montblanc', 'i');
  title := regexp_replace(title, '^kilian paris(?![a-z0-9])', 'Kilian', 'i');
  return regexp_replace(title, '^hermes terre(?! dhermes)(?![a-z0-9])', 'Hermes Terre Dhermes', 'i');
end $$;

create function pg_temp.words_of(name text) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct w collate "C" order by w collate "C"), '{}') from regexp_split_to_table(
    regexp_replace(regexp_replace(name, '(?<=[a-z]{2})-([st])(?![a-z0-9])', '\1', 'g'),
      '(?<![a-z0-9])(la-la|le-parfum)(?![a-z0-9])', '\1=', 'g'), '-(?!la=|parfum=)') w
  where w <> '' and w <> all (string_to_array('de da do di du la le les of and e parfums', ' '))
$$;

create function pg_temp.key_of(title text, filed text, out key text, out gender text)
language plpgsql immutable as $$
declare
  name text := lower(replace(title, ' ', '-'));
  him constant text := '-(?:(?:for|pour)-(?:men|man|him|homme)(?![a-z0-9])|(?:homme|men|man|uomo)$)';
  her constant text := '-(?:(?:for|pour)-(?:women|woman|her|femme)(?![a-z0-9])|(?:femme|women|woman|donna)$)';
  says text := case when name ~ him and name !~ her then 'm' when name ~ her and name !~ him then 'w' else '' end;
  rest text[];
begin
  if says = '' or filed <> '' and filed <> says then
    key := array_to_string(pg_temp.words_of(name), ' ');
    gender := filed;
    return;
  end if;
  gender := says;
  rest := pg_temp.words_of(regexp_replace(name, case says when 'm' then him else her end, ''));
  if cardinality(rest) >= (case when split_part(name, '-', 1) = any (string_to_array(
      'armaf armani azzaro boucheron burberry cerruti dsquared2 givenchy gucci guess kenzo lacoste '
      || 'lanvin lattafa montblanc prada rabanne valentino versace', ' ')) then 2
      when name ~ '^(jean-paul-gaultier|yves-saint-laurent|van-cleef-arpels|comme-des-garcons|jean-louis-scherrer|agatha-ruiz)-' then 4
      else 3 end) then
    key := array_to_string(rest, ' ') || '|' || says;
  else
    name := regexp_replace(name, '-(?:for-)?(wo)?m[ae]n$', '-\1men');
    key := array_to_string(pg_temp.words_of(regexp_replace(name, '-pour-(homme|femme)$', '-\1')), ' ');
  end if;
end $$;

update public.shop_products set offer_type = 'gift_set'
  where offer_type = 'bottle' and title ~* ' (caixa de (oferta|brinde)|set de regalo)(?![a-z0-9])';

-- A name not found at Scento is asked for again once it is a better one.
update public.perfumes p set name = t.name,
    info_checked_at = case when p.info is null then null else p.info_checked_at end
  from (select id, pg_temp.tidy(name, exists (select from public.shop_products s
      where s.perfume_id = perfumes.id and s.offer_type = 'gift_set')) as name
    from public.perfumes) t
  where t.id = p.id and t.name <> p.name and t.name <> '';
update public.shop_products set title = pg_temp.tidy(title, offer_type = 'gift_set')
  where title <> pg_temp.tidy(title, offer_type = 'gift_set');

-- Each perfume's new key, from the name its first shop gave it.
create temp table named on commit drop as
  select p.id, p.concentration, k.key, k.gender,
    split_part(k.key, '|', 1) as plain
  from public.perfumes p
  cross join lateral (select coalesce(
    (select s.title from public.shop_products s where s.perfume_id = p.id order by s.id limit 1),
    regexp_replace(concat_ws(' ', p.brand, p.name), '[^A-Za-z0-9]+', ' ', 'g')) as title) t
  cross join lateral pg_temp.key_of(t.title, p.gender) k;
create index on named (plain, concentration);

create function pg_temp.join_all(pairs text) returns void language plpgsql as $$
declare kept bigint; gone bigint;
begin
  for kept, gone in execute pairs loop
    update public.perfumes k set brand = coalesce(k.brand, g.brand),
        name = case when k.brand is null and g.brand is not null then g.name else k.name end,
        info = coalesce(k.info, g.info), info_checked_at = coalesce(k.info_checked_at, g.info_checked_at)
      from public.perfumes g where k.id = kept and g.id = gone;
    perform public.merge_perfumes(kept, gone);
    delete from named where id = gone;
  end loop;
end $$;

-- The same key for the same people; then the key a shop files under nobody
-- with the only one filed under somebody; then the name that says it.
select pg_temp.join_all($$
  select * from (select min(id) over (partition by key, concentration, gender) as kept, id from named) t
  where kept <> id$$);
select pg_temp.join_all($$
  select a.id, b.id from named a join named b using (key, concentration)
  where a.gender <> '' and b.gender = '' and not exists (select from named c
    where c.plain = a.plain and c.concentration = a.concentration and c.gender not in ('', a.gender))$$);
select pg_temp.join_all($$
  select a.id, b.id from named a join named b using (plain, concentration, gender)
  where a.key = a.plain and b.key <> b.plain and a.gender <> ''$$);

-- In two steps: a new key may be another's old one.
update public.perfumes p set match_key = '~' || p.id
  from named n where n.id = p.id and (n.key, n.gender) is distinct from (p.match_key, p.gender);
update public.perfumes p set match_key = n.key, gender = n.gender
  from named n where n.id = p.id and p.match_key = '~' || p.id;
