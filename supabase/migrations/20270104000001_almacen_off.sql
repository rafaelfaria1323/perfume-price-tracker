-- Almacén de Perfumes is switched off before its lists were ever read: too
-- little is known about who sells (docs/sources.md; Rafael, 2026-12-26).
select cron.unschedule(jobname) from cron.job where jobname = 'list-almacen';
