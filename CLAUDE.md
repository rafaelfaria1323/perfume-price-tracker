# Perfume price tracker

Personal web app (owner: Rafael): search a perfume, see its information and
which shops sell it at what price, follow it, be alerted when it gets cheap.
Design: `docs/superpowers/specs/`; plan: `docs/superpowers/plans/`; what may
be read, and why: `docs/sources.md`; other shops found, for later:
`docs/shops.md`; accounts and secrets: `docs/hosting.md`; how the app looks,
and why: `docs/look.md`.

## Working on it

- Make the technical decisions and explain them briefly. Ask Rafael only about
  cost, risk, or loosening the fetching rules.
- Rules and statistics only, no AI. Free sources only.
- UI text in pt-PT (default, "você") and en-GB; code, comments and commits in
  English.
- Push to a `claude/...` branch and open a pull request; Rafael merges.
- Every piece of work is reviewed by a second agent before it is called ready
  (Rafael, 2026-12-25): one that starts fresh, reads the diff against this file,
  the spec and the plan, and changes nothing. Fix what is real, with a test that
  failed first; tell Rafael what was found and what was left.
- Never change a migration that is on `main`: add a new one. Every migration
  comes with a test in `supabase/tests/`.

## Commands

`make check` runs what CI runs for everything but the app: `make db-test` (migrations and SQL tests
on a local Postgres), `make functions-test` (Deno format, lint and tests;
`DENO="npx deno"` where Deno is not installed) and `make tool-test` (the scripts
in `tool/`; needs shellcheck).

The app needs Flutter (`app/.fvmrc`): `make app-check` (format, analyze, test),
`make app-build`, `make app-run`, `make app-screenshots` (pictures of the
screens; CI keeps them with each pull request).

Merging to `main` applies the new migrations, keeps what the schedules need in
Vault (`tool/save_vault.sh`), deploys the functions and publishes the app
(`deploy.yml`); the shops' lists are read weekly and the followed perfumes daily
by pg_cron (`docs/hosting.md`, 5); `catalogue.yml` reads one shop's list by hand.

## Fetching rules (do not loosen without asking Rafael)

- While the app is personal, terms that forbid copying no longer keep a shop out
  (Rafael, 2026-12-26). A refusal does: no robot check, 403 or robots.txt is
  ever worked around. Before the app earns money or is opened to others, the
  shops are asked, and those that say no are switched off.
- Only `pt.primor.eu`, `www.perfumesecompanhia.pt`, `www.cheprofumo.com`,
  `www.my-origines.com` and `acqueprofumeria.it` (Rafael, 2026-12-25),
  `libertynicheboutique.com`, `www.scentamor.de`, `parfumgroup.de` and
  `www.parfumdreams.pt` (Rafael, 2026-12-26), `www.newscent.pt` and
  `arabicparfums.com` (Rafael, 2026-12-26, although their terms forbid copying:
  `docs/sources.md`), `www.perfumesclub.pt`, `www.douglas.pt`, `www.druni.pt`,
  `www.easycosmetic.de`, `www.tendance-parfums.com`,
  `www.beautytheshop.com` and `www.incenza.com` (the same), and
  `www.scento.com`. Not `www.almacendeperfumesoutlet.com`: its reader is there,
  but switched off
  (Rafael, 2026-12-26; `docs/sources.md`).
- Per shop: never parallel, at least 6 s apart, robots.txt obeyed (read again
  after 24 h). On 403, 429, 503 or a page that is not what was asked for: stop
  and pause the shop 24 h, no retry. Honest user agent.
- A page checked less than 6 h ago is not read again.
- Saved shop pages are never committed; test fixtures are trimmed to the
  structured data they test.

## Database rules

- Only the Edge Functions and the database's own jobs write prices and alerts;
  signed-in users read, and write what is their own: whom they follow, what
  they have read, their devices. A new table needs its own `grant` and row-level
  security.
- Functions `set search_path = ''` with fully qualified names; executable only
  by whom they are granted to.
- Money is integer cents (EUR), sizes integer ml. Prices are without delivery
  everywhere, ranking and alerts too: no shop gets a delivery cost (Rafael,
  2026-12-26).

## App rules

- Per feature: `domain/` and the cubits are plain Dart (`package:bloc`, no
  Flutter), `data/` talks to Supabase, `presentation/` draws.
- Delivery is "portes não incluídos", never "sem portes": that can mean free.
- Texts only from the ARB files (`context.strings`; the scent notes' names from
  `note_names.dart`), prices through `Formatters`; colours and text styles
  only from `core/theme.dart`.
- A price is never shown without what it is for: type, size, that delivery is
  not included, whether the shop still has to order it, and on the perfume's
  page when it was checked.
- Everything fits 320 px with text at 200 % (the page tests check it).
