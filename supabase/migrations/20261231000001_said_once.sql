-- Names saved with a word twice by mistake ("Hugo Boss Boss Bottled Night",
-- "Gucci Guilty Intense Intense"), and Miu Miu's saved as "Miu ...". The same
-- rules as _shared/naming.ts, which writes the new ones; "Amor Amor" stays.

-- The lock of save_catalogue() and save_page(): never in the middle of one.
select pg_advisory_xact_lock(1);

create function pg_temp.said_once(name text) returns text language plpgsql immutable as $$
begin
  name := regexp_replace(name, '^([a-z0-9]+(?: [a-z0-9]+){1,3}) \1(?![a-z0-9])', '\1', 'i');
  name := regexp_replace(name, '^(?!miu )([a-z0-9]+) \1(?![a-z0-9])', '\1', 'i');
  name := regexp_replace(name, '^miu(?! miu(?![a-z0-9]))(?![a-z0-9])', 'Miu Miu', 'i');
  name := regexp_replace(name,
    '^((?:hugo|jean paul|laura|roberto|elizabeth|cerruti|lolita|karl|ted|emanuel|salvatore|philipp|pepe|carolina|women s) ([a-z0-9]+)) \2(?![a-z0-9])',
    '\1', 'i');
  return regexp_replace(name,
    '(?<![a-z0-9])(intense|elixir|extreme|homme|uomo|absolute) \1(?![a-z0-9])', '\1', 'gi');
end $$;

update public.perfumes set name = pg_temp.said_once(name)
  where brand is null and name <> pg_temp.said_once(name);
update public.shop_products set title = pg_temp.said_once(title)
  where title <> pg_temp.said_once(title);

-- Where a page has told the house, it stands apart from the name.
update public.perfumes set brand = null, name = 'Miu Miu'
  where brand = 'Miu Miu' and name = 'Miu';
update public.perfumes p
  set name = upper(left(t.rest, 1)) || substr(t.rest, 2)
  from (select id, substr(pg_temp.said_once(brand || ' ' || name), length(brand) + 2) as rest
    from public.perfumes
    where starts_with(pg_temp.said_once(brand || ' ' || name), brand || ' ')) t
  where t.id = p.id and t.rest <> '' and lower(t.rest) <> lower(p.name);

-- They are now looked up with their house, which finds more of them.
update public.perfumes set info_checked_at = null
  where info is null and info_checked_at is not null;
