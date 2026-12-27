# Perfume Price Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search a perfume, see its information and which shops sell it at what price (testers and gift sets included), follow it and be alerted when it gets cheap.

**Architecture:** A Supabase database holds a catalogue built from the shops' public product lists. An Edge Function reads a perfume's shop pages when someone opens it, and daily for followed perfumes; a database lock keeps requests to one shop apart. A Flutter web app reads the database and calls that function.

**Tech Stack:** Supabase (Postgres, Auth, Edge Functions on Deno, pg_cron, pg_net, Vault), TypeScript, Flutter web (flutter_bloc, get_it, go_router, supabase_flutter), GitHub Actions, Cloudflare Pages.

**Spec:** `docs/superpowers/specs/2026-12-25-perfume-price-tracker-design.md`; shop facts in `docs/sources.md`.

## Global Constraints

- Free sources only: `pt.primor.eu`, `www.perfumesecompanhia.pt`, `www.scento.com`. No other host is ever requested. (Since then also `www.cheprofumo.com`, `www.my-origines.com`, `acqueprofumeria.it`, `libertynicheboutique.com`, `www.scentamor.de`, `parfumgroup.de`, `www.parfumdreams.pt`, `www.newscent.pt`, `arabicparfums.com`, `www.perfumesclub.pt`, `www.douglas.pt`, `www.druni.pt`, `www.easycosmetic.de`, `www.tendance-parfums.com`, `www.beautytheshop.com` and `www.incenza.com`: `CLAUDE.md` holds the list.)
- Per shop: requests never parallel, at least 6 s apart; robots.txt obeyed and re-read after 24 h; on 403, 429, 503 or a non-HTML page, stop and pause that shop 24 h. No retry after those. User agent `perfume-price-tracker/0.1`.
- A page checked less than 6 h ago is not read again.
- Money is integer cents, EUR only. Sizes are integer ml.
- Offer types: `bottle`, `tester`, `gift_set`, `refill`. Always labelled, one ranking, cheapest total first.
- Unknown delivery is shown as unknown, never as free (since 2026-12-26: prices without delivery).
- Every price shows when it was checked.
- UI text in pt-PT (default, "você") and en-GB. Code, comments and commits in English.
- Login is private: sign-ups disabled, accounts added by Rafael.
- The service-role key is used only by Edge Functions. Saved shop pages are never committed; fixtures are trimmed by hand to the structured data they test.
- Rules only, no AI.

## Review Focus

1. A shop is paused or fails while a perfume is opened: the last known prices stay, with their real check time, and the screen says that shop could not be refreshed. (Tasks 5, 8)
2. "Recarregável" (a refillable bottle) is not a refill. (Task 2)
3. Two people open the same perfume at once: each page is read once. (Task 4)
4. A shop page changes and prices cannot be read: old offers are kept and the page is marked for review, never saved as 0 or deleted. (Tasks 3, 5)
5. Search with accents, apostrophes or another word order ("l'interdit givenchy", "lancome") finds the perfume. (Task 1)

## File Structure

```
supabase/migrations/      catalogue, fetch_state, follows_alerts, schedules, push
supabase/tests/           stubs.sql and one *_test.sql per migration
supabase/functions/_shared/
  types.ts                OfferType, ParsedOffer, ShopAdapter
  naming.ts               shop address -> brand/name key, concentration, type
  structured_data.ts      ld+json extraction
  shops/primor.ts, shops/perfumes_companhia.ts
  robots.ts, fetcher.ts   polite fetching
  scento.ts               perfume information
  store.ts                every database write
  refresh.ts              refreshPerfume, refreshCatalogue, refreshFollowed
supabase/functions/refresh/index.ts   HTTP entry
app/lib/core/, app/lib/features/{auth,search,perfume,follows,alerts}/{domain,data,presentation}/
tool/db_test.sh           migrations + SQL tests on a local Postgres
.github/workflows/        check.yml, deploy.yml
```

---

## Milestone 1: prices in the database

### Task 1: Catalogue schema and search

**Files:**
- Create: `supabase/migrations/20261226000001_catalogue.sql`, `supabase/tests/stubs.sql`, `supabase/tests/catalogue_test.sql`, `tool/db_test.sh`, `Makefile`, `CLAUDE.md`, `README.md`

**Interfaces:**
- Produces (tables in `public`):
  - `shops(id text pk, name text, delivery_cents int null, free_delivery_from_cents int null, delivery_checked_on date null)`, seeded with `primor` and `pc`, delivery null
  - `perfumes(id bigint identity pk, brand text null, name text, concentration text, match_key text, info jsonb null, info_checked_at timestamptz null, unique(match_key, concentration))`
  - `shop_products(id bigint identity pk, shop_id, url text unique, title text, offer_type offer_type, perfume_id, last_listed_at, checked_at null, needs_review bool default false)`
  - `offers(id bigint identity pk, shop_product_id, sku text, gtin text null, size_ml int null, offer_type, price_cents int check (> 0), in_stock bool, checked_at, unique(shop_product_id, sku))`
  - `price_points(offer_id, price_cents, in_stock, observed_at)`, written by a trigger on `offers` only when price or stock changes
- Produces: view `perfume_offers` (`security_invoker`) with `perfume_id, shop_id, shop_name, url, size_ml, offer_type, price_cents, delivery_cents, total_cents, in_stock, checked_at`; `delivery_cents` is 0 when the price reaches `free_delivery_from_cents`, and `total_cents` is null when delivery is unknown
- Produces: `search_perfumes(q text, max int default 30) returns table(id, brand, name, concentration, lowest_cents int)`
- Produces: `perfume_lowest(perfume bigint) returns table(size_ml int, offer_type offer_type, lowest_cents int, observed_at timestamptz)`; a row with null type is the lowest overall for that size

- [ ] **Step 1:** Write `tool/db_test.sh`: a fresh database, `stubs.sql` (roles `anon`, `authenticated`, `service_role`; `auth.users`, `auth.uid()`), each migration in one transaction, then each test in a rolled-back transaction. `make db-test` runs it.
- [ ] **Step 2: Write the failing test** `catalogue_test.sql`, asserting:
```sql
-- given Givenchy L'Interdit (eau de parfum) and Lancôme La Vie Est Belle
assert (select count(*) from search_perfumes('l''interdit givenchy')) = 1;
assert (select count(*) from search_perfumes('lancome belle')) = 1;
assert (select count(*) from search_perfumes('   ')) = 0;
-- price 8750, delivery 499, free from 5000 -> total 8750; free from 10000 -> 9249
-- delivery_cents null -> total_cents is null, never price_cents
-- updating an offer with the same price adds no price point; 8750 -> 8400 adds one
-- perfume_lowest returns 8400 for (80, 'bottle') and for (80, null)
-- perfume_offers leaves out an offer without a size, unless it is a gift_set
-- anon selects nothing; authenticated cannot insert, update or delete
```
- [ ] **Step 3:** Run `make db-test`. Expected: FAIL, relation does not exist.
- [ ] **Step 4:** Write the migration. Search: `unaccent` and lower-case, apostrophes removed, every word of the query must appear in `brand || name || concentration` with its spaces and hyphens removed (so "l'interdit", "linterdit" and "l-interdit" are the same); `pg_trgm` orders the results.
- [ ] **Step 5:** Run `make db-test`. Expected: PASS.
- [ ] **Step 6:** Commit `feat(db): catalogue, offers and search`.

### Task 2: Reading a shop address

**Files:**
- Create: `supabase/functions/_shared/types.ts`, `supabase/functions/_shared/naming.ts`, `supabase/functions/deno.json`
- Test: `supabase/functions/_shared/naming_test.ts`

**Interfaces:**
- Produces:
```ts
type OfferType = "bottle" | "tester" | "gift_set" | "refill";
type Concentration = "eau de parfum" | "eau de toilette" | "eau de cologne" | "parfum" | "elixir";
interface ParsedName { title: string; matchKey: string; concentration: Concentration; offerType: OfferType }
function parseAddress(shop: "primor" | "pc", url: string): ParsedName | null; // null: not a perfume
function offerTypeOf(text: string): OfferType;
```

- [ ] **Step 1: Write the failing tests:**
```ts
// same perfume, different type -> same key
key("primor", ".../carolina-herrera-coffret-good-girl-blush-eau-de-parfum-152472.html") // gift_set
  === key("pc", ".../carolina-herrera-good-girl-blush-eau-de-parfum/12345M.html");      // bottle
// a repeated brand counts once
key("pc", ".../baldessarini-baldessarini-uomo-coffret-eau-de-toilette/61906M.html")
  === key("primor", ".../baldessarini-uomo-eau-de-toilette-1.html");
// flankers stay apart
key(good girl) !== key(good girl blush); sauvage elixir !== sauvage eau de parfum
offerTypeOf("Power of You Eau de Parfum Estojo de presente") === "gift_set"
offerTypeOf("Tester Good Girl") === "tester"
offerTypeOf("Good Girl recarga 150 ml") === "refill"
offerTypeOf("Good Girl frasco recarregável") === "bottle"
parseAddress("primor", ".../lola-tesoura-de-barba-e-nariz-1747.html") === null
parseAddress("primor", ".../x-desodorizante-eau-de-parfum-1.html") === null
```
- [ ] **Step 2:** Run `deno test supabase/functions`. Expected: FAIL, module not found. (Deno comes from npm: `npx deno`.)
- [ ] **Step 3:** Implement. The key is the address's unique words, sorted, without accents, a single letter joined to the next word (`l-interdit` is `linterdit`), and without the trailing product number, type words, concentration words or filler (`de`, `da`, `para`, `mulher`, `homem`). Type words: tester `tester|sem-caixa`; gift set `coffret|estojo|cofre|conjunto|estuche|gift-set`; refill `recarga|refill`, whole words only. Not perfume: no concentration, or any of `desodorizante|gel|creme|locao|leite|champo|sabonete|vela`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(shops): read brand, concentration and type from addresses`.

### Task 3: Shop page parsers

**Files:**
- Create: `_shared/structured_data.ts`, `_shared/shops/primor.ts`, `_shared/shops/perfumes_companhia.ts`, `_shared/shops/fixtures/{primor_set,pc_bottle,pc_set}.html`
- Test: `_shared/shops/primor_test.ts`, `_shared/shops/perfumes_companhia_test.ts`

**Interfaces:**
- Consumes: `OfferType`, `offerTypeOf`
- Produces:
```ts
interface ParsedOffer { sku: string; gtin: string | null; sizeMl: number | null; offerType: OfferType; priceCents: number; inStock: boolean }
interface ParsedPage { brand: string; name: string; offers: ParsedOffer[]; moreUrls: string[] }
class PageNotUnderstood extends Error {}
interface ShopAdapter { id: "primor" | "pc"; origin: string; sitemaps: string[]; parsePage(html: string, url: string): ParsedPage }
```

- [ ] **Step 1: Write the failing tests** (fixture values are those read on 2026-12-25):
```ts
// primor_set: three offers, brand "Carolina Herrera", all gift_set, all 80 ml
{ sku: "4EF05893", gtin: "8411061134559", priceCents: 9995, inStock: false }
{ sku: "4EF06232", gtin: "8411061142363", priceCents: 10695, inStock: true }
{ sku: "4EF06233", gtin: "8411061145852", priceCents: 9995, inStock: false }
// pc_bottle: one offer, brand "Givenchy", 80 ml, 7845, in stock, gtin "3274872372153";
//            moreUrls holds the 35ml and 50ml variation addresses, not the selected one
// pc_set: gtin "4011700911172", 4815, gift_set, sizeMl null
// no product data, price 0, or a currency other than EUR -> throws PageNotUnderstood
```
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Primor: `Product.offers` joined by SKU to `gs1:hasVariant` (`@id` ends in `#variant-<sku>`), size from `gs1:netContent` when the unit is `MLT`. Perfumes & Companhia: the `Product` in `@graph`; size from the `js-product-size` button marked `selected`; a size inside the `recarga` block makes the offer a `refill`. Sitemaps: Primor `/media/sitemap_pt_product_product.xml`; P&C the `*-product.xml` files in `/sitemap_index.xml`.
- [ ] **Step 4:** Run. Expected: PASS. Then read one variation address by hand and confirm that `parsePage` accepts it; if it answers JSON, add that shape with its own fixture.
- [ ] **Step 5:** Commit `feat(shops): Primor and Perfumes & Companhia parsers`.

### Task 4: Polite fetching

**Files:**
- Create: `supabase/migrations/20261226000002_fetch_state.sql`, `supabase/tests/fetch_state_test.sql`, `_shared/robots.ts`, `_shared/fetcher.ts`
- Test: `_shared/robots_test.ts`, `_shared/fetcher_test.ts`

**Interfaces:**
- Produces (SQL, service role only): `claim_fetch(shop text) returns int`: milliseconds to wait before the request, or -1 when the shop is paused. It locks the shop's row and moves the next free slot 6 s on. `pause_shop(shop text, reason text)` pauses for 24 h. `claim_product(product bigint) returns boolean`: true only for the first caller within 6 h of the last check or 2 minutes of the last claim.
- Produces:
```ts
class ShopPaused extends Error {}
class NotAllowed extends Error {} // robots.txt or a host outside the list
class Fetcher { constructor(deps: { http: typeof fetch; db: FetchState; sleep(ms: number): Promise<void> }); get(shop: ShopId, url: string): Promise<string> }
function robotsAllows(robotsTxt: string, pathAndQuery: string): boolean; // group *, longest match wins
```

- [ ] **Step 1: Write the failing tests:** two `claim_fetch` calls return 0 then about 6000; after `pause_shop`, -1; the second `claim_product` is false. `robotsAllows` refuses `/pt/pesquisa/?q=x` with P&C's rules and `/x?query=y` with Primor's, and allows a product page of each. `Fetcher`: a 403, 429 or 503 pauses the shop, throws `ShopPaused` and makes exactly one request; a redirect to another host throws `NotAllowed`; a timeout (20 s) throws without pausing.
- [ ] **Step 2:** Run `make db-test` and `deno test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Redirects are followed by hand so each target is checked.
- [ ] **Step 4:** Run both. Expected: PASS.
- [ ] **Step 5:** Commit `feat(fetch): one polite request at a time per shop`.

### Task 5: Refreshing a perfume and the catalogue

**Files:**
- Create: `_shared/store.ts`, `_shared/scento.ts`, `_shared/refresh.ts`, `supabase/functions/refresh/index.ts`
- Test: `_shared/scento_test.ts`, `_shared/refresh_test.ts`

**Interfaces:**
- Consumes: Tasks 1-4
- Produces:
```ts
type ShopResult = { shop: ShopId; status: "fresh" | "updated" | "paused" | "failed" };
function refreshPerfume(id: number, deps: Deps): Promise<ShopResult[]>;
function refreshCatalogue(shop: ShopId, deps: Deps): Promise<{ listed: number; added: number }>;
function refreshFollowed(deps: Deps, budgetMs: number): Promise<{ checked: number; left: number }>;
function lookUpInfo(brand: string, name: string, concentration: Concentration, http: typeof fetch): Promise<PerfumeInfo | null>;
interface PerfumeInfo { family: string | null; top: string[]; heart: string[]; base: string[]; notes: string[]; page: string } // notes: flat list when there is no pyramid
```
- Produces: `POST /functions/v1/refresh` with `{ "perfume": 12 }` (signed-in user) answering `{ "shops": ShopResult[] }`; `{ "catalogue": "primor" }` and `{ "followed": true }` only with the service secret

- [ ] **Step 1: Write the failing tests** with in-memory stores: the two shops run side by side and one failing leaves the other's result; `PageNotUnderstood` sets `needs_review` and leaves the offers as they were; a SKU gone from a page that was read becomes out of stock; a barcode found under two perfumes of the same concentration merges them, and a different concentration does not; an address gone from a shop's list keeps its offers and history, only its `last_listed_at` stops moving. `lookUpInfo` accepts only a match with the same house and name, without accents (Dior "Sauvage" never takes "Sauvage Elixir"; its eau de parfum takes "Sauvage Eau de Parfum", its eau de toilette "Sauvage"), checks the answer's concentration, and returns null without a match. "Sauvage" has no pyramid, so its `notes` are Bergamot, Pepper, Amberwood. The entry answers 401 without a user and 403 to a user asking for `catalogue`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Scento: `GET /api/perfume/v1/search?q=&kind=perfume`, then `/perfumes/{last part of page}`; cached 90 days in `perfumes.info`, a miss 30 days. The catalogue refresh keeps only addresses `parseAddress` accepts, upserts in batches of 500, and refuses to run when the new list is under half the last one.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(refresh): prices when a perfume is opened`.

### Task 6: Checks and deployment

**Files:**
- Create: `.github/workflows/check.yml`, `.github/workflows/deploy.yml`, `docs/hosting.md`

**Interfaces:**
- Consumes: `make db-test`, `deno test supabase/functions`
- Produces: secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`

- [ ] **Step 1:** `check.yml` on every PR: database tests, `deno fmt --check`, `deno lint`, `deno test`; and, once `app/` exists, `flutter analyze` and `flutter test`.
- [ ] **Step 2:** `deploy.yml` on merge to `main`: missing migrations, then the function, then the app.
- [ ] **Step 3:** `docs/hosting.md`: what Rafael does by hand (create the free Supabase project, disable sign-ups, add his account, create the Cloudflare Pages project, add the secrets), each with where to click.
- [ ] **Step 4:** Read both shops' delivery costs to mainland Portugal by hand, record them with the date in `docs/sources.md`, and set them in a migration. If one is not published, it stays null.
- [ ] **Step 5:** After the first deploy, refresh both catalogues and open five perfumes Rafael names. Expected: each shop answers `updated`. If a shop refuses Supabase's servers, stop and tell Rafael; do not work around it.
- [ ] **Step 6:** Commit `ci: checks and deployment`.

## Milestone 2: the app

### Task 7: App shell, login and search

**Files:**
- Create: `app/` (Flutter 3.50.0, web), `app/lib/core/{theme,formatters,router,di}.dart`, `app/lib/l10n/app_{pt,en}.arb`, `app/lib/features/auth/**`, `app/lib/features/search/**`
- Test: `app/test/formatters_test.dart`, `app/test/search_cubit_test.dart`, `app/test/search_page_test.dart`

**Interfaces:**
- Consumes: `search_perfumes`
- Produces: `PerfumeSummary({required int id, String? brand, required String name, required String concentration, int? lowestCents})`; `abstract interface class SearchRepository { Future<List<PerfumeSummary>> search(String query); }`; `Formatters.price(int cents, AppLanguage language)`; routes `/login`, `/`, `/perfume/:id` (`/following` and `/alerts` come with tasks 9 and 10)

- [x] **Step 1: Write the failing tests:** `Formatters.price(8990, pt)` is `89,90 €` and in English `€89.90`; `SearchCubit` waits 300 ms after typing, searches from 2 letters, and ignores an answer that arrives after a newer search; the page shows results, "nothing found" and a retry on error, at 320 px wide with text at 200 % and no overflow; a signed-out visitor to `/` lands on `/login`.
- [x] **Step 2:** CI `flutter test`. Expected: FAIL.
- [x] **Step 3:** Implement with `material_ui`, as in the motorcycle tracker. Plan the look with the `frontend-design` skill first.
- [x] **Step 4:** CI. Expected: PASS.
- [x] **Step 5:** Commit `feat(app): login and search`.

### Task 8: The perfume page

**Files:**
- Create: `app/lib/features/perfume/{domain,data,presentation}/**`
- Test: `app/test/offer_ranking_test.dart`, `app/test/perfume_cubit_test.dart`, `app/test/perfume_page_test.dart`

**Interfaces:**
- Consumes: `perfume_offers`, `perfume_lowest`, `POST refresh`
- Produces: `Offer` (fields of `perfume_offers`), `enum OfferType { bottle, tester, giftSet, refill }`, `List<Offer> rankOffers(List<Offer> offers, {int? sizeMl, Set<OfferType> hidden = const {}})`

- [x] **Step 1: Write the failing tests:**
```dart
// rankOffers: by total; without a total, by price; out of stock last
// tester 7000+499, bottle 8750+0, set 8990+0 -> tester, bottle, set
// hidden {tester} -> bottle, set; sizeMl 80 -> only 80 ml, plus sets with no stated size
```
  The cubit shows saved prices at once, then refreshes; when a shop is `paused` or `failed`, its old offers stay and the page says "Não foi possível atualizar a Primor" with the old check time. The page shows a label on every type but `bottle`, "portes desconhecidos" for unknown delivery, each check time, the notes with a Scento link, and nothing about notes when there are none.
- [x] **Step 2:** CI. Expected: FAIL.
- [x] **Step 3:** Implement: header, notes, size chips, type filter, offers, lowest seen (overall and per type). An offer opens the shop's page in a new tab.
- [x] **Step 4:** CI. Expected: PASS.
- [x] **Step 5:** Commit `feat(app): perfume page with offers`.

## Milestone 3: following

### Task 9: Follow, daily check and history

**Files:**
- Create: `supabase/migrations/20261227000001_follows_alerts.sql`, `supabase/migrations/20261227000002_schedules.sql`, `supabase/tests/follows_alerts_test.sql`, `app/lib/features/follows/**`
- Modify: `app/lib/features/perfume/presentation/perfume_page.dart`
- Test: `app/test/follows_cubit_test.dart`, `app/test/price_history_test.dart`

**Interfaces:**
- Produces: `follows(user_id, perfume_id, size_ml int null, target_cents int null, types offer_type[] default all four, pk(user_id, perfume_id))`, row-level security to the owner; `alerts(id, user_id, offer_id, total_cents, delivery_known bool, created_at, read_at null, pushed_at null)`; `make_alerts() returns int`; `price_history(perfume bigint, size int) returns table(day date, offer_type offer_type, lowest_cents int)`

- [ ] **Step 1: Write the failing tests:** a user sees only their own follows and alerts; `make_alerts` creates one alert when an in-stock total is at or below the target, none for the same offer again until its total falls further, none for a type not chosen or another size, and when delivery is unknown the price alone is compared and the alert is marked `delivery_known = false`; `price_history` carries a price forward on days without a change.
- [ ] **Step 2:** Run `make db-test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Schedules in pg_cron through pg_net, the service secret in Vault: `refreshFollowed` with a 120 s budget every 10 minutes from 05:00 to 07:50 UTC, then `make_alerts` at 08:05; each catalogue once a week, on different days.
- [ ] **Step 4:** Implement the heart, the sheet (size, target, types), the Following list and the history chart (read the `dataviz` skill first).
- [ ] **Step 5:** Run `make db-test` and CI. Expected: PASS.
- [ ] **Step 6:** Commit `feat(follows): daily check, history and targets`.

### Task 10: Alerts on the phone

**Files:**
- Create: `supabase/migrations/20261227000003_push.sql`, `supabase/functions/push/index.ts`, `_shared/push.ts`, `app/lib/features/alerts/**`, `app/web/push-worker.js`
- Test: `_shared/push_test.ts`, `supabase/tests/push_test.sql`, `app/test/alerts_page_test.dart`

**Interfaces:**
- Consumes: `alerts`
- Produces: `push_subscriptions(user_id, endpoint text unique, p256dh, auth, language)`; `sendAlerts(deps): Promise<{ sent: number; removed: number }>`

- [ ] **Step 1: Write the failing tests:** an alert is sent once per device in the device's language; a 404 or 410 removes that subscription; another error leaves `pushed_at` empty for the next run; the text names the perfume, size, type, shop and total ("Tester 100 ml na Primor: 74,99 €"), adding "+ portes" when delivery is unknown.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with `npm:web-push`; the VAPID private key is a function secret. Sent at 08:10 UTC. The Alerts page lists them, marks them read and turns notifications on for the device.
- [ ] **Step 4:** Run. Expected: PASS. Rafael then confirms one real notification on his phone.
- [ ] **Step 5:** Commit `feat(alerts): notifications when a target is met`.
