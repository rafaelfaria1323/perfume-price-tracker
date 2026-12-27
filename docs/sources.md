# Data sources

Rule: before anything reads a source regularly, its access is checked and
recorded here. robots.txt is not permission. The terms of use decided until 2026-12-26; what
decides since is below.
Read the legal notice too (Impressum, "aviso legal", "ficha técnica"): Parfumdreams
and easyCosmetic limit copying there, not in their terms. Looked for again at the
shops in use on 2026-12-26: those of ParfumGroup and Liberty forbid nothing, Che
Profumo's is empty, and Primor, Perfumes & Companhia, My Origines and Acque
Profumeria link to none on the pages looked at. Scentamor's is closed to programs:
Rafael read it that day, and it says nothing about copying. All this is silence,
not a permission.

**Since 2026-12-26, while the app is personal** (Rafael's decision, not a
permission from any shop): terms that forbid copying no longer keep a shop out.
We go from the least intrusive way to the most: a ready list the shop publishes,
then its sitemap and list pages, then a page per perfume only when somebody opens
or follows it. What stays: one request at a time, 6 s apart, our own name,
robots.txt obeyed, and a shop that refuses (a robot check, 403) is left alone.
Before the app earns money or is opened to others, each of these shops is asked,
and one that says no is switched off.

## One perfume, many names

Until a page's barcode is read, only the name tells that two shops sell the same
perfume. `_shared/naming.ts` makes the names alike; a join cannot be undone, so
what is not certain stays apart:

- A set's own words ("Presente", "Estojo de Oferta"), "unissex", "Parfums" and the
  small words (de, la, le...) never count. "The" does: Antonio Banderas' The Icon
  is for him, Icon for her.
- "For Men", "pour Homme", "For Him" and a "Man" at the end are one thing, but only
  when enough of the name is left without them: Versace Man is not Versace pour
  Homme, nor Hugo Woman Boss Femme.
- Such a name is joined with one that does not say it ("Cool Water") only where a
  shop files that one under the same people. Filed under nobody, it stays apart:
  Bond No 9's The Scent of Peace and the one for Him are two perfumes.
- A change of these rules needs a migration that puts the saved names right, as
  `20270116000001_one_name.sql` did: a shop's address keeps the perfume it was
  first given.

## Who sells: checked before a shop is built

Since 2026-12-26 (Rafael asked). Look for buyers' reviews, their number as well
as their mark, complaints of fraud or fakes, and who runs the shop. None of it
proves that a perfume is genuine. This is what a search engine showed of the
shops on 2026-12-26; the pages themselves were not read:

| Shop | Buyers say | So |
|---|---|---|
| Che Profumo | 4.9 of 5, over 500 reviews (Trustpilot); several say its testers are original | Good |
| Scentamor | About 4.95 of 5, 284 reviews (Trusted Shops, which checked its identity) | Good |
| ParfumGroup | 4.6 of 5, some 43,000 reviews (Trustpilot), and 4,239 on Trusted Shops, one of them about a lost parcel. ParfumGroup GmbH, Büdingen, HRB 9434, tax number shown (its own page) | Good |
| Parfumdreams | 4.5 of 5, 49,310 reviews (erfahrungen.com); 3.5 to 4 on Trustpilot, by country; late or lost parcels. Parfümerie Akzente GmbH, Heilbronn, HRB 581012 (its own page) | Good, but deliveries can fail |
| Perfumes & Companhia | A known Portuguese chain; Portal da Queixa has complaints of late orders, and one doubt about authenticity | Good |
| Primor | A large chain with shops; complaints of orders and refunds that never came (Trustpilot, Portal da Queixa) | Good, but deliveries can fail |
| My Origines | Some 186,000 reviews (Trustpilot); mostly praised elsewhere, one complaint of a scam (Test-Achats) | Good, with complaints |
| Acque Profumeria | 4.4 of 5, 352 reviews (Trustpilot), for its `.com` address: not confirmed that it is the same shop as the `.it` we read. Complaints of damaged bottles, and of testers not announced as such | Probably fine, with complaints |
| Liberty Niche Boutique | No independent review found; Rafael has bought from it before (said on 2026-12-26) | Kept (Rafael) |
| Newscent | 4.5 of 5, 350 reviews (Trustpilot); does not answer bad ones. Jayesh Champklal Popat Unipessoal Lda, Amadora (its own page) | Good |
| Arabic Parfums | Mostly good reviews (Trustpilot), for its `.es` address; number not noted | Probably fine |
| Perfume's Club | Mixed: 4.5 of 5, 620 reviews of its Belgian site, 4.1, 217, of its Austrian one, 3.3, 51, of its American one (Trustpilot); Portal da Queixa has it near the bottom of its kind, with 3 of 10 complaints solved: slow refunds, wrong articles, one doubt about a scent | Known and large, but refunds can be slow |
| Douglas | A large chain with shops in Portugal; 3.8 of 5, 126 reviews (Trustpilot); Portal da Queixa calls it "reasonable": articles missing, slow refunds, a customer service that does not answer | Good, but online orders have complaints |
| Druni | A large Spanish chain; Portal da Queixa calls it "reasonable": it answers 93 % of the complaints and solves 62 %: articles missing or wrong, late orders, slow refunds, little help in Portuguese. No Trustpilot number found | Known and large, but online orders have complaints |
| easyCosmetic | 4.8 of 5 (Trusted Shops, number not shown); 4.5, 239 reviews of its Belgian site (Trustpilot); one buyer doubts a perfume. Beauty Perfectionists Ltd., London, with a postal address in Berlin (its own page) | Good, with one complaint |
| Tendance Parfums | 3.9 of 5, 319 reviews (Trustpilot); a parcel lost | Probably fine |
| Beauty The Shop | 4.3 of 5, 4,119 reviews (Trustpilot); some complaints of broken or wrong bottles, slow refunds, and one of a fake | Good, with complaints |
| Incenza | 4.2 of 5, 689 reviews (Trustpilot); 4.68, 585 (iGraal); complaints of late parcels. France Diffusion Parfums SAS, Marseille (its own page) | Good, with complaints |
| Almacén de Perfumes Outlet | 3.9 of 5, 6 reviews (Trustpilot); claims of fraud on ScamDoc, some perhaps about another shop | **Doubtful: switched off** |

## 2026-12-25: first check of five shops

A few pages per shop, read once with an honest user agent. Not legal advice.

| Shop | Pages answer? | Terms on automated use | Result |
|---|---|---|---|
| Primor | Yes | No ban found in the general conditions of the Spanish site | Candidate |
| Perfumes & Companhia | Yes | No ban found in the terms page | Candidate |
| Perfume's Club | Yes | Reproduction of any content forbidden without written agreement | Only with an agreement; has an affiliate programme. In use since 2026-12-26 by Rafael's decision above |
| Douglas | Yes | Forbids software that copies the site or its content | Only through an official feed. In use since 2026-12-26 by Rafael's decision above |
| Notino | robots.txt only; the home page answered 403 | Not read | Not read; only through an official feed |

The delivery costs below are what was read then. The app shows none and counts
none (Rafael, 2026-12-26): its prices are without delivery.

### The two candidates

- Both publish price, currency, stock status and barcode as structured data
  on the product page (one page of each checked). Primor lists every size on
  one page.
- Their product lists feed our own search. Primor: its product sitemap. Perfumes
  & Companhia: its perfume section, 120 products a page, at the address its
  "Carregar mais Produtos" button uses (allowed by its robots.txt, read on
  2026-12-25). Not its sitemap: of 28 perfumes linked from pages we had, 21
  were missing there, Libre and Boss Bottled among them.
  Perfumes & Companhia's robots.txt refuses its search pages, and Primor's
  refuses its search parameters, so those are never used.
- Primor's Spanish list: 38,159 products, about 3,380 with a fragrance word
  in the address, about 3,070 with a set word (not only perfume sets).
- Perfumes & Companhia: 11084 products, about 871 with a fragrance word
  in the address, 478 with "coffret" (not only perfume sets).
- **No address in either list contains a tester word.** Testers may still
  exist under another name; not checked. They come from Che Profumo, below.
- Primor's Portuguese site, `pt.primor.eu`, is the one to use. No ban found
  in its general conditions. 37,704 products, about 3,680 with a fragrance
  word in the address; none names a tester. Sizes and barcodes are in its GS1
  structured data. Its robots.txt refuses search parameters, not products.
- Perfumes & Companhia shows one size per page; the others have their own
  address in the size buttons.
- Delivery to mainland Portugal, read on 2026-12-25. Perfumes & Companhia: 3 €,
  free above 35 € (its terms page). Primor: free from 25 € (its product
  pages); the cost below that is on a help site we do not read, so it is
  unknown.

## Che Profumo (testers), read on 2026-12-25

`www.cheprofumo.com`, Italy. Rafael found at its checkout that it delivers to
Portugal, and agreed to the app reading it (2026-12-25).

- **Terms**: its conditions of sale say nothing about reading, copying or
  programs; its legal notice is empty. That is silence, as with the two above,
  not a permission.
- **robots.txt** opens the product pages and the list to every program.
  `agents.md`, Shopify's standard text, asks AI agents that act for a buyer to
  sign their requests, even for reading. We take that not to cover this app, a
  plain program that reads public pages under its own name and never buys:
  our reading, which Rafael accepted, not the shop's word. If the shop refuses
  or objects, it is no longer read.
- **List**: `/products.json`, 250 products a page, 18 requests once a week.
  It has what the addresses and the sitemap lack: the brand, and what is in
  stock. 4,205 products, 1,706 in stock; the app takes 1,145 of them: 771
  testers, 355 bottles, 11 sets and 8 refills.
- **Left out**: samples, miniatures, vintage and part-used bottles ("pieno al
  90%") and damaged boxes, which would look like the cheapest offer for the
  wrong reason; "parfum de toilette", for which the app has no word;
  products with several sizes or concentrations under one name (5); what is
  sold out when the list is read.
- **Testers**: "TESTER" in the name, and new bottles sold without their box
  ("no scatola"). "no cap" is shown as "Sem tampa".
- **Barcodes** are on some pages only (1 of 4 testers looked at), so most
  products meet the other shops' by brand and name: 315 did on that day.
- **Delivery** to Portugal: 21 €, "standard international shipping" at its
  checkout (Rafael, 2026-12-25). Whether a large order goes free is not known.
  The 5 €, free from 79.99 €, is for Italy.

## My Origines (normal bottles, refills and sets), read on 2026-12-25

`www.my-origines.com/pt`, the Portuguese site of a French shop.

- **Terms**: Rafael read its general conditions, which robots.txt keeps
  programs out of: nothing about copying or programs. That is silence, not a
  permission.
- **robots.txt** opens the products and the lists by page number. It refuses
  search, filters and sorting, so those are never used. A page after the last
  leads to a refused address: the reader stops at the last one the page names.
- **List**: by concentration, for women and for men, then the gift sets: 118
  pages of 28 products, once a week. A list shows 1,000 products at most, and
  that of women's eau de parfum has 1,149, so some 150 are not seen there.
  2,718 products on that day: 2,197 bottles, 518 sets and 3 refills on pages of
  their own. No testers. If one of these lists is gone, the others are still
  read, and the function's log says which.
- **Product page**: every size on one page, with its price, barcode and stock,
  refills too.
- **Left out**: what the app cannot name with certainty. Sample boxes, body
  care and mists; lines without a concentration we know, such as "Cologne"
  (Jo Malone), "Perfume" (Fame) or "Elixir" (Y L'Elixir).
- **For women or for men** is often not in the text. Two digits of the
  shop's own reference say it: where another shop says it too, all 193 agreed.
  Some 6 % of what these digits call women's or men's is on both lists, and
  the app shows it as the digits say.
- **Not told apart**: a few pairs with the very same text and different
  barcodes, such as Jil Sander's two "Sun Men Eau de parfum" and Dolce &
  Gabbana's two "Devotion Male". They count as one perfume.
- **By brand and name**, 912 are in Primor's or Perfumes & Companhia's list;
  barcodes join more once pages are opened.
- **Delivery** to Portugal by CTT: 4.95 €, free from 59 € (its delivery page).

## Acque Profumeria (testers and normal bottles), read on 2026-12-25

`acqueprofumeria.it`, Italy. Rafael saw the delivery to Portugal at its
checkout (2026-12-25).

- **Terms**: its conditions of sale say nothing about reading, copying or
  programs. That is silence, not a permission.
- **robots.txt** opens the product pages and the list to every program, as at
  Che Profumo. `agents.md` says that reading store data needs no
  authentication.
- **List**: `/products.json`, 250 products a page, 7 requests once a week. It
  names each size and says whether it is in stock. 1,278 products, cosmetics
  included; the app takes 510 perfumes: 292 as testers, 202 bottles, 15 sets
  and 1 refill. A perfume with several sizes counts as the first in stock.
- **Product page**: every size on one page, with its price, stock and barcode.
- **Testers**: most say "PROMO/SENZA SCATOLA" in the size: new and unused,
  without the box, "from remainders, stocks or samples". "PROMO/SCARTATO" is
  taken as the same: 3 of the 23 such pages say "questo articolo è un tester",
  the others say nothing. Without its cap
  (only in the description) it is shown as "Sem tampa". "SENZA CELLOPHANE" is
  a new bottle in its box, opened.
- **Barcodes**: the shop often repeats one size's barcode on the others. When
  two sizes share one, neither keeps it.
- **Left out**: miniatures and bottles under 10 ml, vintage, what has no size
  anywhere, a size marked only "PROMO", and a perfume whose title, label and
  text disagree on the size (1 in stock on that day) or the concentration (2).
- **By brand and name**: of the well-known houses' perfumes, about four in five
  were in the app already.
- **Price**: the listed one. A discount taken off in the basket, such as the
  Christmas one of 10 % to 30 % until 6 January, is not counted: the shop may
  be cheaper than shown.
- **Delivery** to Portugal: 20 € (Rafael, 2026-12-25). Whether a large order
  goes free is not known. Its shipping page
  says 5.50 €, free from 60 €, for Italy and Europe alike; the checkout is what
  counts.

## Liberty Niche Boutique (niche houses), read on 2026-12-26

`libertynicheboutique.com`, Portugal. Added for the niche houses the others
lack: Amouage, Initio, Maison Crivelli, Maison Francis Kurkdjian, Kilian.

- **Terms**: they say nothing about reading, copying or programs. That is
  silence, not a permission.
- **robots.txt** opens the product pages and the list to every program.
- **List**: `/products.json`, 104 products, 77 of them for sale. It does not say
  the concentration, and an extrait is another perfume than the eau de parfum.
  The product page does, so once a week the page of each one for sale is read
  too: about 100 requests, some 12 minutes.
- **Product page**: size, price, barcode and stock. On all 104, what the app
  reads agrees with the list.
- **Pre-orders**: 61 of the 68 the app takes. The shop orders them only once
  they are bought: about 15 working days, it says. The app shows
  "Pré-encomenda" beside their price, in alerts and notifications too. The
  history and the lowest price seen say only that it may have been one. At one
  price, what the shop has comes first.
- **Testers**: "Unboxed" is the same bottle without its box, new, full and with
  its cap. 1 for sale on that day.
- **Left out**: 8 whose page says only "Perfumes & Colognes", which does not
  tell the concentration (Xerjoff Naxos and Alexandria II, three Orto Parisi,
  two Byredo, Amouage Outlands), and Borntostandout Black Crème, which reads
  like a cream.
- **Its categories can be wrong**: Nishane Hacivat, sold out on that day, is
  among the eaux de parfum while its text says extrait. Such a one is left out.
- **`agents.md`** is Shopify's standard text: `shops.md`, "Reading pages
  directly", says how we read it.
- **Delivery** to Portugal: 8.45 €, free from 250 €. Its product pages say 8.45 €
  up to 249.99 € and nothing at 259.99 €; the 250 € is read from that. Not
  checked at its checkout.

## Scentamor (niche houses), read on 2026-12-26

`www.scentamor.de`, Germany. Added for Mind Games, and a hundred more niche
houses.

- **Terms**: robots.txt closes them to programs, so Rafael read them: nothing
  about reading, copying or programs. That is silence, not a permission.
- **robots.txt** opens the product pages and the list to every program.
- **List**: `/products.json` of the German shop, 1,427 products in 7 requests.
  The English one translates the names too: "Wisent" is "European bison" there.
- **Concentration**: in the first line of each product's text. The page files
  extraits under "Eau de Parfum" as well, so that is not used.
- **Product page**: size, price, barcode and stock. On the 8 looked at, they
  agree with the list.
- **Taken**: 1,060 perfumes in stock, 19 of them Mind Games.
- **Left out**: samples ("Abfüllung") and discovery sets; 23 eaux de parfum
  whose text calls them an extrait further down (Mind Games Prodigy); those
  whose first line has no concentration (Mind Games Gambit); three of Jan Barba,
  a name that reads as "beard"; a night serum; Nuit Vagabonde Cuir de Peau, the same words as
  its Peau de Cuir.
- **Testers**: none seen.
- **Delivery** to Portugal: 12.90 €, free from 250 €, as its delivery page says.

## ParfumGroup (designer, Arabic and niche), read on 2026-12-26

`parfumgroup.de`, Germany. Added for the number of its perfumes: its
dearer delivery is no reason to leave it out (Rafael).

- **Terms**: nothing about reading, copying or programs. That is silence, not
  a permission.
- **robots.txt** opens the lists and the product pages to every program.
- **List**: `/collections/parfum/products.json`, 2,810 products in stock in 12
  requests and an empty one. It says every size, and what is in stock.
- **Product page**: every size with its price, stock and barcode. On the 8
  looked at, they agree with the list. Sold out, some have a price of 0 €.
- **Taken**: some 2,730 perfumes; about 1,280 the app had already. More join
  them by barcode once their pages are read: the shop adds years ("2021") and
  "Pour Homme" where others do not.
- **Sizes**: "Nachfüllpackung" is a refill, "Nachfüllbar" a bottle that can be
  refilled. What a set holds is shown in the shop's German.
- **Left out**: samples and miniatures under 10 ml, old versions ("Alte
  Vision"), several bottles at one price, hair and home perfumes, products
  that are only a gift set (mostly several perfumes), and "Hugo Boss Woman",
  the same words as "Hugo Woman". Two perfumes called "Crème" are lost too,
  which every shop's reader takes for a cream.
- **For whom**: from its tags, unless the name says the opposite.
- **Testers**: none.
- **Delivery** to Portugal: 16.90 €, at the checkout (Rafael) and on its delivery
  page; its shipping policy still says 9.99 €. Not to islands, which the app
  says. Some products ("Gratis Versand") are said to make the order free;
  whether abroad too is not known.

## Parfumdreams (designer and niche), read on 2026-12-26

`www.parfumdreams.pt`, Germany, with a Portuguese site. Added for the number of
its perfumes and its cheap delivery.

- **Terms**: nothing about reading, copying or programs. Its **legal notice**
  ("Impresso") does: copying is allowed only "para fins pessoais"; any other
  processing, duplication or distribution needs consent, and so does copying
  "para fins comerciais". Rafael knows this wording and decided on 2026-12-26
  that this app, a personal project, may read it. **That is his reading, not the
  shop's permission.** If the app is ever opened to more people or earns
  money, ask the shop first or switch it off.
- **robots.txt** opens the lists, their pages (`?p=`) and the products; it closes
  the filters, the search and the account pages, which are never asked for.
- **List**: perfumes for women and for men and their gift sets, 30 products a
  page: 113 requests, about 15 minutes a week. Only what is in stock. The
  sitemap has some 3,000 addresses, sold out ones too, but they do not say
  which version of a perfume they are.
- **Product page**: every size with its price and stock, most with a barcode.
- **Taken**: some 2,190 products. About half have a name the app had already;
  more join by barcode once their pages are read.
- **Names**: a range and a version. Both make the name ("Irresistible", "Very
  Floral"), unless the range only groups perfumes ("Les Males", "Le Male").
  `parfumdreams.ts` holds those ranges, the houses that work so throughout
  (Montale, Mancera, Nishane...) and the few names the shop translates ("Linda
  gardénia" for "Gorgeous Gardenia").
- **Price**: the one everybody pays. Not counted: the lower one of its
  PREMIUM club, nor codes shown on the page.
- **Left out**: under 10 ml, sets of several perfumes or of small ones to try,
  sets that do not say what they hold, hair and home perfumes, products that
  do not say which perfume they are ("Classic Collection"), and those that give
  no concentration in words we know.
- **For whom**: from its section, when that says it.
- **Testers**: none found.
- **Delivery** to Portugal: 5.95 €, free from 49 €, by GLS in 5 to 6 working days,
  as its delivery page says. It says nothing about islands.

## Almacén de Perfumes Outlet (testers), read on 2026-12-26: switched off

**Switched off on 2026-12-26 (Rafael), before its lists were ever read by the
app**: few reviews, claims of fraud, and pages that name a person, an industrial
estate and a Gmail address but no tax number (our program could not open its
terms, which Rafael read). A buyer on Fragrantica's forum got a perfume that seemed authentic. The reader
(`almacen.ts`) stays, unused: it has no schedule, `catalogue.yml` leaves it out
and `refresh` refuses it. To switch it on, with Rafael's word: a new migration
for the schedule, and the shop back in the other two.

`www.almacendeperfumesoutlet.com`, Spain. Built for its testers.

- **Terms**: Rafael read them (2026-12-26): nothing about reading, copying or
  programs. That is silence, not a permission. The window they open in refuses
  our program, so it is never asked for them.
- **robots.txt** opens everything to every program.
- **List**: the pages of its men's, women's and gift set sections, 12 products
  each: 70 requests, about 9 minutes a week, and the same products as its
  sitemap. A page past the last one is the first one again, so the number of
  products says where to stop. `/print/` has everything in one page, but no
  addresses.
- **Product page**: name, price, reference and how many can be ordered. No
  barcode and no brand: one product is one bottle, and its name says the size
  and the rest.
- **Names**: houses by their initials ("P R", "H B", "J P G"), and many
  misspelt. `almacen.ts` holds the houses it knows and the other shops' words
  for the names; on that day 528 of the 693 different names led to a perfume
  the app already had. A house it does not know is left out.
- **Taken**: 696 products: 527 testers, 148 bottles, 20 sets and a refill.
- **Testers**: an asterisk. "New and full, in a plain box or none, some without a
  cap", its pages say. "SIN CAJA" without the asterisk counts as one too.
- **Left out**: names without a size or a concentration, damaged boxes (unless
  a tester), old bottles, samples, several bottles at one price (its "Zona Outlet"), and
  cosmetics.
- **Delivery** to Portugal: 16 €, also with 150 € in the basket (Rafael,
  2026-12-26). Whether a larger order goes free is not known.

## Scento (perfume information), read on 2026-12-25

Free, no key, 1,600+ perfumes, notes included. The terms allow looking things
up and building tools that read from it; not overloading it, nor copying it
wholesale to rebuild a competing catalogue. Its documentation asks to cache
answers. So: one lookup per perfume when it is opened, cached, never a bulk copy.

Many perfumes link only to their house; their notes are still at
`/perfumes/<name>-<house>`, which is asked, and used when its name and house
are the ones searched for.

Checked on 2026-12-26 with 35 of our perfumes (15 sold by three or more shops,
20 of any): 3 found, 5 with the addresses above: 4 of the 15 and 1 of the 20.
So roughly one in four of the popular ones, and by the 20 about 5-10% of our
10,300 (a small sample).

## Scent families in the shops (read on 2026-12-26)

- ParfumGroup: in the list read every week ("Duftrichtung: Blumig-holzig"),
  226 of the 250 perfumes looked at; notes in 235.
- Acque Profumeria: in its list too ("Famiglia olfattiva"), 59 of
  the 80 perfumes among the 250 products looked at.
- My Origines: on the product page ("Família olfativa: Floral"), both pages
  looked at, with notes.
- Perfumes & Companhia: on the product page, in a tab, both looked at.
- Primor: notes on the page, no family. Not seen at Che Profumo, Liberty and
  Parfumdreams; Scentamor has only tags.

Used from the first four: the two lists give it once a week, for the perfumes
whose text states it, the two pages when a perfume is opened or followed, and no
request is made for it. Only the family is kept, not the notes. The words are
turned into Scento's families by `supabase/functions/_shared/families.ts`: the
first word that names one counts. "Aromatic" (and "fougère"), "fresh" and
"chypre" are none of Scento's: they are three families of our own, only when no
other word names one. A perfume shows Scento's family when it has one, else what
most of its shops say, each counted once.

## Later, not in the first version (Rafael, 2026-12-25: free sources only)

- Price lookup services (paid), affiliate feeds, and shops that need an
  agreement. More testers than Che Profumo's and Acque
  Profumeria's depend mostly on these.
- Every other shop found, with testers, delivery and terms: `shops.md`.

## Newscent (normal bottles), read on 2026-12-26

`www.newscent.pt`, Portugal.

- **Terms** forbid reproducing or copying its material. Read by Rafael's decision
  above, not with the shop's permission.
- **robots.txt** opens the products and the list.
- **List**: `/products.json`, 250 products a page, 5 requests once a week.
  980 products, 595 in stock; the app takes 510: 504 bottles, 5 sets, 1 refill.
- **Names**: it writes "ET", "EP" and "H", and "Woman" or "Man" before the
  concentration; the reader puts them as the other shops do.
- **Left out**: what names no concentration (some 70, many of them not perfume),
  damaged boxes, old packaging, packs, products whose size nothing tells.
- **Barcodes** are on the pages, sometimes as the shop's own reference.
- **Delivery**: free to the mainland, 5.90 € to the islands (its own page).

## Arabic Parfums (Arab and niche houses, a few testers), read on 2026-12-26

`arabicparfums.com`, Spain.

- **Terms** name scraping and forbid it without written permission. Read by
  Rafael's decision above, not with the shop's permission: the first to switch
  off if it objects.
- **robots.txt** opens the products and the lists.
- **List**: its own collection of full bottles, 250 a page, once a week; the end
  is before page 20. Not `/products.json`, where most are samples of 3 to 10 ml.
  Of five pages, 692 products were in stock and 539 are taken, 2 of them testers.
- **Concentration**: from the name, else the shop's label, else the description
  when it tells only one. Where label and description both told one, they agreed
  in 333 of 341. What tells none is left out: most of what is not taken.
- **Left out** too: samples, sets, products without a size in their name, and
  those whose name tells another house than the shop's label does.
- **Barcodes** are on some pages only.
- **Delivery** to Portugal: 8.99 €, free from 99 € (its own page).

## Perfume's Club (normal bottles, refills and gift sets), read on 2026-12-26

`www.perfumesclub.pt`, the Portuguese site of a Spanish shop.

- **Terms** forbid reproducing any content without written agreement. Read by
  Rafael's decision above, not with the shop's permission.
- **robots.txt** opens the products and each house's page, and closes the search,
  the filters and a list's second page. None of those is asked for.
- **List**: the houses come from its sitemap of perfumes (209 of them), then a
  page for each, once a week. A page shows at most 56 products: the 8 houses with
  that many are also read for women and for men, some 225 pages in all, and the sitemap once in each call. What a
  house has beyond 56 for women or for men is not seen (Guerlain, Saphir).
  Of some 3,500 products the app takes some 2,930, 180 of them gift sets.
- **Names** are partly translated by a machine ("água doce" for "agua fresca"),
  and its addresses are sometimes another product's: the reader puts right what
  it knows. An odd name can remain, as a perfume of its own.
- **Concentration**: a parfum is filed under "Eau de Parfum" too. The name says
  it, or else the address; where neither does ("The Scent Elixir"), it stays an
  eau de parfum, apart from the other shops' parfum.
- **Gift sets** tell their concentration only on their own page. One is taken
  when the bottles of the same name have a single concentration; the others, some
  200, are left out. Its page is refused when the box holds an eau de toilette or
  a cologne and the bottle is stronger, or the other way round. An eau de parfum
  and a parfum cannot be told apart there: the shop writes "Eau de Parfum" for
  both.
- **Left out** too: body and hair mists, gels, solid perfumes, baby colognes,
  perfumed oils.
- **Scent family** only when the shop names a single one: several come in the
  order of the alphabet.
- **Barcodes** are on the pages, one for each size.
- **Delivery** to Portugal: 3.95 € on a page looked at, 4.95 € on another.

## Douglas (normal bottles, refills and gift sets), read on 2026-12-26

`www.douglas.pt`, the Portuguese site of a German chain.

- **Terms** forbid software that copies the site or its content. Read by Rafael's
  decision above, not with the shop's permission.
- **robots.txt** opens the products and the brands' pages, and closes the search,
  the filters and a list's second page. None of those is asked for.
- **List**: one sitemap has every product, some 16,600 of all kinds, and the
  addresses name them. Chanel's do not ("chanel-eau-de-parfum-vaporizador"): its
  perfumes are named on the pages of its 20 lines. Some 23 requests a week.
- **One address for each perfume.** Every size has its own, and the page of one
  shows them all, so only the newest of a name is listed and read. An address
  that has a newer one on its page counts as gone, and its prices are hidden until
  the next weekly list has the newer. Two products with exactly the
  same name (an older bottle, "Zadig") are seen as one: only the newest shows.
- **Prices**, sizes and stock are in the page, in what it tells the shop's own
  search. Only the size shown has its **barcode** there, and that may be
  another than the one asked for.
- **Concentration** comes from the address. A few say only "elixir" or "perfume":
  the reader knows what they are for some houses, and leaves the others out.
- **Gift sets** say the size of the bottle, and not what else is in the box.
- **Left out**: hair and body mists, oils, creams, and Chanel's bag-size sprays and
  their refills. Also the Chanel perfumes whose address names no concentration
  (N°5 Eau Première, Allure Homme Sport Eau Extrême, Coco Mademoiselle L'Eau
  Privée, Bleu L'Exclusif). Dior's "Roller Pearl" are in, by that name.
- **Scent family** only when the shop names a single one: several come in the
  order of the alphabet.
- **Delivery** is free from 35 €; the cost below that was not seen.

## Druni (normal bottles, refills and gift sets), read on 2026-12-26

`www.druni.pt`, the Portuguese site of a Spanish chain.

- **Terms** forbid copying, passing on or using its contents without written
  permission. They say nothing of programs. Read by Rafael's decision above, not
  with the shop's permission.
- **robots.txt** opens the products and names the sitemap, and closes the search,
  the filters and the basket. None of those is asked for.
- **List**: one sitemap has every address of the shop, some 39,000, and one
  request a week reads it. An address is the name, the house, the strength and
  for whom ("one-million-black-rabanne-eau-de-parfum-para-hombre"). The houses are
  in the same sitemap ("marcas/rabanne"), so the reader knows where the name
  ends and puts the house in front. A house that is not there stays at the end
  of the name.
- **Strength** comes from the address too. What it calls "perfume" is a parfum,
  and so is a name that ends in "parfum" ("One Million Parfum"), which the shop
  files under eau de parfum. "Le Parfum" is a name, and follows the address.
- **Prices**, sizes, stock and barcodes are in the page's structured data, one
  for each size. With a single size, only the page's title says it.
- **The same perfume at two addresses** happens (an older bottle, or an article
  entered again): both are read, and each shows its own prices.
- **Gift sets** often do not say the size of the bottle.
- **Left out**: hair and body mists, creams, babies' colognes, solid and home
  perfumes, minis and calendars. Children's perfumes are in. Of Chanel's perfumes
  the shop has two, both limited editions.
- **Scent family**: the page names none in its data.
- **Delivery**: 3.95 €, free from 25 €.

## easyCosmetic (normal bottles, refills and gift sets), read on 2026-12-26

`www.easycosmetic.de`, a German shop run from London.

- **Its legal notice** allows copying only to order or to use the site "as a
  shopping resource"; anything else needs written permission. Read by Rafael's
  decision above, not with the shop's permission.
- **robots.txt** opens the products and names the sitemap, and closes the account,
  the orders and the reviews. None of those is asked for.
- **List**: one sitemap has every address of the shop, some 34,600, and one
  request a week reads it. An address is the house, the line and the product
  ("dior/sauvage/dior-sauvage-edp-vapo.aspx"): some 6,800 are perfumes.
- **Names**: the shop writes the line in the name ("Memo Paris Collection Cuirs
  Nomades African Leather"). Lines called a collection, and a few others the
  other shops leave out, are dropped. Where they are not, the perfume stays
  alone until a barcode joins it. "Classic" is an older bottle of the same perfume.
- **Prices**, sizes, stock and barcodes are in the page's structured data, one
  for each size. The struck-out price and the lowest of 30 days are not read.
- **Gift sets**: their address does not say the strength. A set is taken only
  when the shop sells its perfume in a single one (some 240 of 631 sets, 9 of 9
  looked at were right); the page says what it holds.
- **The same perfume at two addresses** is common (refillable, or an older
  bottle): both are read, and each shows its own prices.
- **Perfumes of the same name** stay apart: "Y" for men and for women, Roja's
  "Enigma" for men and for women. Two are left out, as their names count the same
  words as another's: Givenchy's Gentleman of 1974 (the one of 2017 is in) and
  "Boss Woman" ("Hugo Woman" is in).
- **Left out**: hair and body products, solid perfumes, purse sprays, travel sets,
  minis, and what has no strength in its address (Bohoboco's "perfume", N°5
  L'Eau). It has no testers.
- **Scent family**: the page names several feelings ("sweet", "spicy"), not a
  family, so none is taken. **For whom** is only on the page, so the list says it
  for few.
- **Delivery**: 9.99 €. The prices are those of the German site; whether they
  change with Portuguese VAT was not seen.

## Tendance Parfums (normal bottles, refills and gift sets), read on 2026-12-26

`www.tendance-parfums.com`, a French shop with Portuguese pages under `/pt/`.

- **Its terms** want permission for any copying beyond strictly private use, and
  never allow the photos. Read by Rafael's decision above, not with the shop's
  permission; no photo is read.
- **robots.txt** opens the products and the sitemap, and closes its `/api/`, the
  account and the orders. None of those is asked for: its list pages get their
  products from that `/api/`, so they are of no use here.
- **List**: the Portuguese sitemap has every product, some 3,700, and one request
  a week reads it. An address is the name, the strength and the house
  ("spicebomb-extreme-eau-de-parfum-viktor-rolf.html"): some 1,550 are perfumes.
  The houses are a list in the code; a new one is found all the same, but its
  name stays at the end of the perfume's.
- **Prices**, sizes, stock and barcodes are in the page's structured data, one for
  each size. A page of bottles often has the refill too ("Recharge 200 ml").
  A bottle sold with its refill at one price ("Vapo 30 ml + Recharge 125 ml") is
  shown as a gift set, with what it holds.
- **Strengths**: four parfums are called "eau de parfum" in their address (two by
  Montblanc, two by Hugo Boss). They are corrected in the code.
- **Gift sets**: the address seldom says the strength. A set is taken only when
  the shop sells its perfume in a single one, and that is not a parfum: of ten
  such sets looked at, six of the seven others were right, and the three
  "parfums" were eau de parfum on their page. Three of the four wrong ones are
  written in the code. What a box holds is only in the page's own
  data, partly in French, not in the structured data.
- **Perfumes of the same name** stay apart: "Y" for men and for women, "Light
  Blue" for women and for men. "Ricci Ricci" is left out, as its name counts the
  same words as "Nina", and so is a "Boss Man" we could not tell apart.
- **Left out**: hair and body products, mists, solid perfumes, travel sizes, sets
  named after their shower gel, Lalique's crystal bottles, and what has no
  strength in its address, except a few whose strength is known. It has no testers.
- **Scent family**: the page names one ("Amadeirado Especiado").
- **For whom** is on neither the page's data nor most addresses.
- **Delivery**: to a pickup point 7 €, 3.90 € from 60 €; home 15.90 €, 9.90 € from
  60 €.

## Beauty The Shop (normal bottles, refills and gift sets), read on 2026-12-27

`www.beautytheshop.com`, a Spanish shop (Buyin Exclusive, S.L., Albolote, Granada)
with Portuguese pages under `/pt/`.

- **Its terms** forbid copying without permission. Read by Rafael's decision of
  2026-12-26, for personal use, not with the shop's permission; no photo is read.
- **robots.txt** opens the products and the sitemap to programs in general, closes
  the basket, the account and the search, and refuses a list of named programs,
  those that train AI among them. Ours is none of them.
- **List**: the Portuguese sitemap has every product, some 5,500, in one request.
  An address is the house, the name, the strength and the size
  ("memo-paris-marfa-eau-de-parfum-spray-75ml-10"; the last number tells nothing).
  Some 1,830 are perfumes, 1,450 different ones, 860 of which the app knew. Each
  size has its own address.
- **Names**: some houses are written as the other shops write them (Memo Paris,
  Ramon Monegal, Tauer Perfumes), and "limited edition 2026" is taken off.
- **Prices**, stock and barcodes are in the page's structured data. What a gift set
  holds is its description, one thing a line.
- **For whom**: only when the name says it, for the shop files under "women" what is
  for everybody. Jean Paul Gaultier's Scandals and Carolina Herrera's "CH" have one
  name for his and hers: the sizes it sells today are marked by hand, from its pages
  and the other shops. Another size of a Scandal is marked as nobody's.
- **Left out**: samples, bottles under 10 ml, sets of small ones, hair perfumes,
  candles, and what has no strength in its address. It has no testers.
- **Scent family**: the first "Perfil Olfativo" that we know.
- **Delivery**: 4.90 €, free from 199 €, not to Madeira or the Azores.

## Incenza (normal bottles, refills and gift sets), read on 2026-12-27

`www.incenza.com`, a French shop (France Diffusion Parfums SAS, 99 avenue du Prado,
Marseille).

- **Its terms** and legal notice forbid copying without written permission. Read by
  Rafael's decision of 2026-12-26, for personal use, not with the shop's permission;
  no photo is read.
- **robots.txt** opens the products to programs in general and closes the search, the
  basket, the account and the English pages. It asks programs of AI to wait 3 s
  between pages: ours waits 6 s.
- **List**: two sitemaps, two requests, some 4,300 addresses of its perfume shelf.
  Some 3,000 are perfumes, 2,490 different ones, 1,800 of which the app knew. The
  house is the first folder ("parfum-hermes"), for whom the second
  ("parfum-homme-hermes"), the name and the strength the last part.
- **Names**: what an address says of the scent after the strength ("notes boisées",
  "florale ambrée") is taken off at Dior, Kenzo, Mugler, Prada and Valentino, where
  it is no name. "Ambrée" stays at Givenchy, where it is one. "Coffret parfum" is a set
  of the parfum, as the shop's own bottles show, but for Portrait of a Lady.
- **For whom**: the folder, except where the other shops say otherwise, by hand (Yes I
  Do, To Be Super Pure, Jean Marie Farina, two of Carven), and an Eros set, his by
  its own page.
- **Prices**: one page has every size and refill, each with its own price and stock, in
  the page's text. The price is today's, not the one crossed out, and has to be within
  the lowest and the highest of the page's structured data. No barcodes: the shop
  writes its own numbers in most of their places.
- **Gift sets**: what they hold is the list after "contient".
- **Left out**: several bottles at one price ("3 x 10 ml"), sets of samples or
  miniatures or of several perfumes, a bottle sold with its refill, home and hair
  perfumes, Jo Malone (its addresses say only "cologne"), and what names no house. It has no testers.
- **Scent family**: the first "Famille olfactive" that we know.
- **Delivery**: 14.40 € to the door, 9.60 € to a pickup point, 1 to 3 days.
