-- The names saved with a word twice, or as "Miu ...", are put right by their
-- migration, run here again on such rows (tool/db_test.sh runs from the root).
insert into public.perfumes (brand, name, concentration, match_key, info_checked_at)
  select brand, name, 'eau de parfum', 'test ' || expected, now()
  from (values
    (null, 'Hugo Boss Boss Bottled Night', 'Hugo Boss Bottled Night'),
    (null, 'Gucci Guilty Intense Intense', 'Gucci Guilty Intense'),
    (null, 'Armani Code Armani Code', 'Armani Code'),
    (null, 'Dior Dior Addict', 'Dior Addict'),
    (null, 'Miu Leau Rosee', 'Miu Miu Leau Rosee'),
    (null, 'Miu Miu Leau Bleue', 'Miu Miu Leau Bleue'),
    (null, 'Miu', 'Miu Miu'),
    ('Miu Miu', 'Miu', '|Miu Miu'),
    ('Miu Miu', 'Miutine', 'Miu Miu|Miutine'),
    ('Hugo Boss', 'Boss Alive', 'Hugo Boss|Alive'),
    ('Gucci', 'Guilty Absolute Absolute', 'Gucci|Guilty Absolute'),
    ('Dior', 'Homme', 'Dior|Homme'),
    ('Dior', 'Miss Dior', 'Dior|Miss Dior'),
    ('Cacharel', 'Amor Amor', 'Cacharel|Amor Amor'),
    (null, 'Cacharel Lou Lou', 'Cacharel Lou Lou'),
    (null, 'Lacoste L 12 12 Blanc', 'Lacoste L 12 12 Blanc')
  ) as t(brand, name, expected);
insert into public.shop_products (shop_id, url, title, offer_type, perfume_id)
  select 'primor', 'https://pt.primor.eu/' || id, name, 'bottle', id
  from public.perfumes where brand is null;

\i supabase/migrations/20261231000001_said_once.sql

do $$
declare wrong text;
begin
  select string_agg(format('%s|%s, not %s', brand, name, match_key), '; ') into wrong
    from public.perfumes
    where match_key <> 'test ' || case when match_key like '%|%' then coalesce(brand, '') || '|' else '' end || name;
  assert wrong is null, wrong;
  assert not exists (select from public.shop_products s
    join public.perfumes p on p.id = s.perfume_id where p.brand is null and s.title <> p.name);
  assert not exists (select from public.perfumes where info_checked_at is not null);
end $$;
