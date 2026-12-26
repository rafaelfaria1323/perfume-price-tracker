-- Names saved with a word twice by mistake: "Hugo Boss Boss Bottled Night",
-- "Gucci Guilty Intense Intense". The same rules as _shared/naming.ts, which
-- writes the new ones; "Amor Amor" and the house Miu Miu stay.
create function pg_temp.said_once(name text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(name,
    '^(?!miu )([a-z0-9]+) \1(?![a-z0-9])', '\1', 'i'),
    '^((?:hugo|jean paul|laura|roberto|elizabeth|cerruti|lolita|karl|ted|emanuel|salvatore|philipp|pepe|carolina|women s) ([a-z0-9]+)) \2(?![a-z0-9])', '\1', 'i'),
    '(?<![a-z0-9])(intense|elixir|extreme|homme|uomo|absolute) \1(?![a-z0-9])', '\1', 'gi')
$$;

update public.perfumes set name = pg_temp.said_once(name)
  where brand is null and name <> pg_temp.said_once(name);
update public.shop_products set title = pg_temp.said_once(title)
  where title <> pg_temp.said_once(title);
-- "Boss Bottled Night" is looked up under its house's word too, from now on.
update public.perfumes set info_checked_at = null
  where info is null and info_checked_at is not null;
