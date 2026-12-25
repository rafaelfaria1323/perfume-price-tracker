# Data sources

Rule: before anything reads a source regularly, its access is checked and
recorded here. robots.txt is not permission; the terms of use decide.

## 2026-12-25: first check of five shops

A few pages per shop, read once with an honest user agent. Not legal advice.

| Shop | Pages answer? | Terms on automated use | Result |
|---|---|---|---|
| Primor | Yes | No ban found in the general conditions of the Spanish site | Candidate |
| Perfumes & Companhia | Yes | No ban found in the terms page | Candidate |
| Perfume's Club | Yes | Reproduction of any content forbidden without written agreement | Only with an agreement; has an affiliate programme |
| Douglas | Yes | Forbids software that copies the site or its content | Not read; only through an official feed |
| Notino | robots.txt only; the home page answered 403 | Not read | Not read; only through an official feed |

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
  exist under another name; not checked.
- Primor's Portuguese site, `pt.primor.eu`, is the one to use. No ban found
  in its general conditions. 37,704 products, about 3,680 with a fragrance
  word in the address; none names a tester. Sizes and barcodes are in its GS1
  structured data. Its robots.txt refuses search parameters, not products.
- Perfumes & Companhia shows one size per page; the others have their own
  address in the size buttons.
- Delivery to mainland Portugal, read on 2026-12-25. Perfumes & Companhia: 3 €,
  free above 35 € (its terms page). Primor: free from 25 € (its product
  pages); the cost below that is on a help site we do not read, so the app
  shows it as unknown.

## Scento (perfume information), read on 2026-12-25

Free, no key, 1,600+ perfumes, notes included. The terms allow looking things
up and building tools that read from it; not overloading it, nor copying it
wholesale to rebuild a competing catalogue. Its documentation asks to cache
answers. So: one lookup per perfume when it is opened, cached, never a bulk copy.

## Later, not in the first version (Rafael, 2026-12-25: free sources only)

- Price lookup services (paid), affiliate feeds, and shops that need an
  agreement. Testers depend mostly on these.
- Every other shop found, with testers, delivery and terms: `shops.md`.
