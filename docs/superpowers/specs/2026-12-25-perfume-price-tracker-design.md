# Perfume price tracker: design

Approved by Rafael on 2026-12-25, with one change: testers and gift sets are
part of the comparison, because they often have the best prices.
Items marked **(call)** are the builder's decisions, open to correction.

## Intent

Search for a perfume, read its information, and see which shops sell it and
at what price (delivery included at first; since 2026-12-26 without it, see
Offers). Our reading of the why: buy at the best
price and spot fake discounts.

## Goals

- Search any perfume; its page shows brand, concentration, notes and sizes.
- Offers per shop, cheapest first, with price, a link and the time of the last check.
- Follow a perfume: daily check, price history, lowest price seen, and an
  alert when the price drops below the user's target.
- Phone-friendly web app, Portuguese (default) and English, private login.

## Non-goals

- Selling perfume, or shops that buy it from people.
- Shops that do not deliver to Portugal.

## Anti-goals

- An EDT shown as an EDP, or one size's price shown for another.
- A tester or gift set that looks like a normal bottle.
- An old price shown as if it were current.

## Offers

- Every offer has a type: normal bottle, tester or gift set. All three are in
  one ranking by price, each clearly labelled; a filter can show only
  some types.
- Concentration and size always separate offers. **(call)** A gift set is
  listed under the size of its main bottle and shows what else it contains.
- **(call)** An offer whose type, size or concentration cannot be read
  reliably is left out of the ranking and marked for review, never guessed.
- **(call)** History and "lowest seen" are kept per type as well as overall,
  so a one-off tester does not make every normal bottle look expensive.
- Prices are without delivery, and say so (Rafael, 2026-12-26): it depends on the
  address, and a wrong amount is worse than none. A shop that is dear to deliver
  can therefore come first.

- **(call)** Exception: a gift set whose size is not stated is still shown,
  labelled "size not stated", because leaving sets out would hide good prices.
- **(call)** A refill is a fourth type, labelled like the others.

## Approaches

1. **Look up any perfume when it is opened.** Widest choice; slower, probably
   paid, no history at first.
2. **Only followed perfumes, checked daily.** Cheap, with history and alerts;
   a new perfume has no prices until its first check.
3. **Both (chosen).** Look up on opening, then check daily once followed.

## Sources

- **Free sources only for now (Rafael, 2026-12-25).** Start with Primor and
  Perfumes & Companhia, read from their public product lists and pages.
- Later, not in this version: paid price lookup services, affiliate feeds and
  shops that need an agreement. More testers than Che Profumo's and Acque
  Profumeria's (added on the same day, `docs/sources.md`) depend mostly on these.
- A shop is added only after its robots.txt and terms have been read and
  recorded in `docs/sources.md`.
- Perfume information: Scento's free API, looked up per perfume, cached and
  credited with a link. Perfumes it does not know show no notes.

### Checked on 2026-12-25 (details in `docs/sources.md`)

- Usable candidates: Primor and Perfumes & Companhia. Perfume's Club, Douglas
  and Notino only through an agreement or an official feed.
- **(call)** Search runs on our own catalogue, built from the shops' public
  product lists; opening a perfume then reads its product pages.
- Neither candidate names any tester in its product list, so testers need a
  further source: Che Profumo, added on the same day (`docs/sources.md`).
  My Origines came with it, for normal bottles and sets, and then Acque
  Profumeria, for more testers. Liberty Niche Boutique was added on
  2026-12-26, for niche houses; most of what it sells it orders only once it
  is bought, and the app says so beside the price. Scentamor came on the same
  day, for Mind Games and other niche houses. Almacén de Perfumes was built for
  more testers and switched off before it was read (`docs/sources.md`).
  ParfumGroup, also on that day, for many more normal bottles and sets; the app
  says beside its prices that it does not deliver to islands. Parfumdreams, for
  the same reason and a cheaper delivery. Then Newscent, Portuguese, and Arabic
  Parfums, for Arab and niche houses, by Rafael's decision (`docs/sources.md`).
  Scento's terms are read and suit this use.

## How it is built (call)

Flutter web app and Supabase (database, login, schedules), as in the
motorcycle tracker. One difference: shop pages are read by a Supabase Edge
Function (TypeScript) instead of a Dart collector on GitHub Actions, because
opening a perfume must show prices in seconds, not after a workflow starts.
The daily check uses the same function, so each shop has one parser. Each
source sits behind one adapter interface. Rules, no AI.

## Left to the builder

Screen details, table layout, matching rules (EAN first where a source gives
it, then brand + name + concentration + size), and the order of the steps.
