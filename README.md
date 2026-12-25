# Perfume price tracker

Search a perfume and see which shops sell it, at what price: normal bottles,
testers, gift sets and refills in one ranking, each labelled. A private,
personal project.

Follow a perfume, with a target price if you like: its prices are checked every
morning, and an alert comes to the app and to the phone when a shop reaches the
target. A chart shows how the price moved. How to set it up: `docs/hosting.md`.

- `app/`: the web app (Flutter), Portuguese and English
- `supabase/`: database migrations, their tests, and the Edge Functions that
  read the shops
- `docs/`: design, plan, data sources, the look, hosting
- `make help`: commands
