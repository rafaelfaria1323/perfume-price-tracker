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
- Both publish product lists (sitemaps), which can feed our own search.
  Perfumes & Companhia's robots.txt refuses its search pages, and Primor's
  refuses its search parameters, so those are never used.
- Primor's Spanish list: 38,159 products, about 3,380 with a fragrance word
  in the address, about 3,070 with a set word (not only perfume sets).
- Perfumes & Companhia: 11084 products, about 871 with a fragrance word
  in the address, 478 with "coffret" (not only perfume sets).
- **No address in either list contains a tester word.** Testers may still
  exist under another name; not checked.
- Primor's Portuguese site is `pt.primor.eu`. Its terms, prices and delivery
  costs were not read (not allowed by the build session's network); the
  Spanish site was read instead. To check before using it.

## Not checked yet

- Scento, Fragella (perfume information): blocked by the session's network.
- Price lookup services (paid) and affiliate feeds: terms, cost and coverage.
