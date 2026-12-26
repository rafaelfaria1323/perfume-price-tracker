-- Two more shops, Portuguese and Spanish (docs/sources.md). No delivery cost,
-- like the others since 20270107000001.
insert into public.shops (id, name)
  values ('newscent', 'Newscent'), ('arabicparfums', 'Arabic Parfums');
insert into public.fetch_state (source) values ('newscent'), ('arabicparfums');

-- Each its own hour, after the short list of its day.
select cron.schedule('list-newscent', '*/5 4 * * 3', $$select public.ask_list('newscent')$$);
select cron.schedule('list-arabicparfums', '*/5 4 * * 5', $$select public.ask_list('arabicparfums')$$);
