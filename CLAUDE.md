# Perfume price tracker

Personal web app (owner: Rafael): search a perfume, see its information and
which shops sell it at what price, follow it, be alerted when it gets cheap.
Design: `docs/superpowers/specs/`; plan: `docs/superpowers/plans/`; what may
be read, and why: `docs/sources.md`; accounts and secrets: `docs/hosting.md`.

## Working on it

- Make the technical decisions and explain them briefly. Ask Rafael only about
  cost, risk, or loosening the fetching rules.
- Rules and statistics only, no AI. Free sources only.
- UI text in pt-PT (default, "você") and en-GB; code, comments and commits in
  English.
- Push to a `claude/...` branch and open a pull request; Rafael merges.
- Never change a migration that is on `main`: add a new one. Every migration
  comes with a test in `supabase/tests/`.

## Commands

`make check` runs everything CI runs: `make db-test` (migrations and SQL tests
on a local Postgres), `make functions-test` (Deno format, lint and tests;
`DENO="npx deno"` where Deno is not installed) and `make tool-test` (the scripts
in `tool/`; needs shellcheck).

Merging to `main` applies the new migrations and deploys the function
(`deploy.yml`); the shops' lists are read by `catalogue.yml`, started by hand.

## Fetching rules (do not loosen without asking Rafael)

- Only `pt.primor.eu`, `www.perfumesecompanhia.pt` and `www.scento.com`.
- Per shop: never parallel, at least 6 s apart, robots.txt obeyed (read again
  after 24 h). On 403, 429, 503 or a page that is not what was asked for: stop
  and pause the shop 24 h, no retry. Honest user agent.
- A page checked less than 6 h ago is not read again.
- Saved shop pages are never committed; test fixtures are trimmed to the
  structured data they test.

## Database rules

- Only the Edge Functions write, over their own database connection; signed-in
  users read.
  A new table needs its own `grant` and row-level security.
- Functions `set search_path = ''` with fully qualified names; executable only
  by whom they are granted to.
- Money is integer cents (EUR), sizes integer ml. Unknown delivery is null and
  shown as unknown, never as free.
