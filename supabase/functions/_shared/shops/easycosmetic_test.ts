import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { easycosmetic } from "./easycosmetic.ts";
import { fixture } from "./fixtures/read.ts";

const shop = "https://www.easycosmetic.de";
const sauvage = `${shop}/dior/sauvage/dior-sauvage`;
const sizes = await fixture("easycosmetic_sizes.html");
const sizesUrl = `${sauvage}-edp-vapo.aspx`;
const refill = await fixture("easycosmetic_refill.html");
const refillUrl = `${sauvage}-refill-eau-de-parfum.aspx`;
const set = await fixture("easycosmetic_set.html");
const setUrl =
  `${shop}/hermes/terre-dhermes/hermes-terre-dhermes-geschenkset.aspx`;

async function listed(...paths: string[]) {
  const asked: string[] = [];
  const { products, next } = await easycosmetic.readList((url) => {
    asked.push(url);
    return Promise.resolve(
      paths.map((path) =>
        `<url>\n<loc>${shop}/${path}</loc>\n<lastmod>2026-12-26</lastmod>\n</url>`
      ).join("\n"),
    );
  }, 0);
  assertEquals([asked, next], [[`${shop}/sitemap.xml`], null]);
  return products;
}

async function names(...paths: string[]) {
  return (await listed(...paths.map((path) => `${path}.aspx`))).map(
    ({ name }) => {
      const read = parseName(name!)!;
      return `${read.title} | ${read.concentration} ${read.offerType}`;
    },
  );
}

Deno.test("easyCosmetic: one request for the whole list", async () => {
  assertEquals(
    await listed(
      "geschenksets",
      "dior/dior-sauvage.aspx",
      "dior/sauvage/dior-sauvage-edp-vapo.aspx",
    ),
    [{ url: sizesUrl, name: "dior sauvage eau de parfum" }],
  );
  await assertRejects(() => listed("geschenksets"), PageNotUnderstood);
});

Deno.test("easyCosmetic: names", async () => {
  for (
    const [path, expected] of [
      [
        "dior/sauvage/dior-sauvage-refill-eau-de-parfum",
        "Dior Sauvage | eau de parfum refill",
      ],
      [
        "dior/sauvage/dior-sauvage-parfum-vapo-refillable",
        "Dior Sauvage | parfum bottle",
      ],
      [
        "paco-rabanne/1-million/paco-rabanne-1-million-classic-eau-de-toilette-spray",
        "Rabanne 1 Million | eau de toilette bottle",
      ],
      [
        "givenchy/linterdit/givenchy-linterdit-eau-de-parfum-rouge-spray",
        "Givenchy Linterdit Rouge | eau de parfum bottle",
      ],
      [
        "lancome/idole/lancome-idole-leau-de-parfum-spray-nachfuellbar",
        "Lancome Idole | eau de parfum bottle",
      ],
      [
        "elie-saab/le-parfum/elie-saab-le-parfum-edp-vapo",
        "Elie Saab le Parfum | eau de parfum bottle",
      ],
      [
        "jean-paul-gaultier/le-male/jean-paul-gaultier-le-male-le-parfum-eau-de-parfum-intense-spray",
        "Jean Paul Gaultier le Male le Parfum Intense | eau de parfum bottle",
      ],
      [
        "byredo/blanche/byredo-blanche-absolu-de-parfum-spray",
        "Byredo Blanche Absolu | parfum bottle",
      ],
      [
        "giorgio-armani/acqua-di-gio-homme/giorgio-armani-acqua-di-gio-homme-edt-vapo",
        "Armani Acqua di Gio | eau de toilette bottle",
      ],
      [
        "giorgio-armani/code-homme/giorgio-armani-code-homme-parfum-spray",
        "Armani Code | parfum bottle",
      ],
      [
        "gucci/flora-by-gucci-gorgeous-gardenia/gucci-flora-by-gucci-gorgeous-gardenia-edp-vapo",
        "Gucci Flora Gorgeous Gardenia | eau de parfum bottle",
      ],
      [
        "maison-margiela/replica/maison-margiela-replica-by-the-fireplace-edt-vapo",
        "Maison Margiela By The Fireplace | eau de toilette bottle",
      ],
      [
        "nishane/no-boundaries-collection/nishane-no-boundaries-collection-ani-extrait-de-parfum-spray",
        "Nishane Ani Extrait | parfum bottle",
      ],
      [
        "estee-lauder/private-collection/estee-lauder-private-collection-parfum-spray",
        "Estee Lauder Private Collection | parfum bottle",
      ],
      [
        "jo-malone/wood-sage-sea-salt/jo-malone-wood-sage-sea-salt-cologne-spray",
        "Jo Malone Wood Sage Sea Salt | eau de cologne bottle",
      ],
      [
        "creed/aventus/creed-aventus-cologne-eau-de-parfum-spray",
        "Creed Aventus Cologne | eau de parfum bottle",
      ],
      [
        "yves-saint-laurent/y-men/yves-saint-laurent-y-men-edp-vapo",
        "Yves Saint Laurent Y | eau de parfum bottle",
      ],
    ]
  ) assertEquals(await names(path), [expected], path);
});

Deno.test("easyCosmetic: perfumes of the same name stay apart", async () => {
  const roja = "roja/the-mens-collection/roja-the-mens-collection-enigma";
  const products = await listed(
    ...[
      "yves-saint-laurent/y/yves-saint-laurent-y-edt-vapo",
      "yves-saint-laurent/y-men/yves-saint-laurent-y-men-edt-vapo",
      `${roja}-parfum-spray`,
      `${roja}-parfum-spray`.replaceAll("mens", "womens"),
      "giorgio-armani/code-homme/giorgio-armani-code-homme-edt-vapo",
      "givenchy/gentleman/givenchy-gentleman-edt-vapo",
      "hugo-boss/hugo-woman/hugo-boss-hugo-woman-edp-vapo",
      // Left out: the Gentleman of 1974, and "Boss Woman", whose name counts
      // the same words as "Hugo Woman".
      "givenchy/givenchy-gentleman/givenchy-givenchy-gentleman-edt-vapo",
      "hugo-boss/boss-woman/hugo-boss-boss-woman-edp-vapo",
    ].map((path) => `${path}.aspx`),
  );
  assertEquals(
    products.map(({ name }) => {
      const { title, gender } = parseName(name!)!;
      return `${title} ${gender}`;
    }),
    [
      "Yves Saint Laurent Y w",
      "Yves Saint Laurent Y m",
      "Roja Enigma m",
      "Roja Enigma w",
      "Armani Code m",
      "Givenchy Gentleman ",
      "Hugo Boss Hugo Woman w",
    ],
  );
});

Deno.test("easyCosmetic: a word for things that is a perfume's name", async () => {
  assertEquals(
    await names(
      "miu-miu/twist/miu-miu-twist-edp-vapo",
      "juliette-has-a-gun/oil-fiction/juliette-has-a-gun-oil-fiction-edp-vapo",
    ),
    [
      "Miu Miu Twist | eau de parfum bottle",
      "Juliette Has A Gun Oil Fiction | eau de parfum bottle",
    ],
  );
});

Deno.test("easyCosmetic: a gift set takes the only strength", async () => {
  const le = "jean-paul-gaultier/le-male/jean-paul-gaultier-le-male";
  const good = "carolina-herrera/good-girl/carolina-herrera-good-girl";
  assertEquals(
    await names(
      `${le}-geschenkset`,
      `${le}-classic-eau-de-toilette-spray`,
      `${le}-edt-vapo`,
      `${le}-in-blue-eau-de-parfum-spray`,
      // Sold in two strengths, or in none: which one it holds is not known.
      "dior/sauvage/dior-sauvage-geschenkset",
      "dior/sauvage/dior-sauvage-edp-vapo",
      "dior/sauvage/dior-sauvage-edt-vapo",
      "biotherm/body-care/biotherm-body-care-geschenkset",
      `${good}-edp-vapo`,
      `${good}-geschenkset`,
    ).then((all) => all.filter((name) => name.endsWith("gift_set"))),
    [
      "Jean Paul Gaultier le Male | eau de toilette gift_set",
      "Carolina Herrera Good Girl | eau de parfum gift_set",
    ],
  );
});

Deno.test("easyCosmetic: what is no perfume", async () => {
  await assertRejects(
    () =>
      names(
        "kerastase/chronologiste/kerastase-chronologiste-lhuile-de-parfum-refill",
        "dior/sauvage/dior-sauvage-deodorant-spray",
        "chanel/no-5/chanel-no-5-eau-de-parfum-purse-spray",
        "jean-paul-gaultier/le-male/jean-paul-gaultier-le-male-set-mit-travel-spray-75ml-10ml",
        "dior/jadore/dior-jadore-parfum-body-lotion",
        "easycosmetic/easyvapo/easycosmetic-easyvapo-taschenzerstaeuber-5ml",
      ),
    PageNotUnderstood,
  );
});

const bottle = {
  offerType: "bottle" as const,
  contents: null,
};

Deno.test("easyCosmetic: a page with several sizes", () => {
  assertEquals(easycosmetic.parsePage(sizes, sizesUrl), {
    brand: "Dior",
    offers: [
      {
        ...bottle,
        sku: "58372",
        gtin: "3348901428545",
        sizeMl: 200,
        priceCents: 17399,
        inStock: true,
      },
      {
        ...bottle,
        sku: "50580",
        gtin: "3348901368254",
        sizeMl: 60,
        priceCents: 9199,
        inStock: false,
      },
      {
        ...bottle,
        sku: "50581",
        gtin: "3348901368247",
        sizeMl: 100,
        priceCents: 11899,
        inStock: false,
      },
    ],
    moreUrls: [],
  });
});

Deno.test("easyCosmetic: a refill with a single size", () => {
  assertEquals(easycosmetic.parsePage(refill, refillUrl).offers, [{
    sku: "84447",
    gtin: "3348901608077",
    sizeMl: 300,
    offerType: "refill",
    priceCents: 23799,
    inStock: true,
    contents: null,
  }]);
});

Deno.test("easyCosmetic: a gift set and what it holds", () => {
  assertEquals(easycosmetic.parsePage(set, setUrl).offers, [{
    sku: "61736",
    gtin: "3346131431847",
    sizeMl: 50,
    offerType: "gift_set",
    priceCents: 5999,
    inStock: true,
    contents:
      "Eau de Toilette Spray (50 ml) + Hair and Body Shower Gel (40 ml)",
  }]);
});

Deno.test("easyCosmetic: a page it does not understand", () => {
  for (
    const [html, url] of [
      ["<html></html>", sizesUrl],
      [sizes, refillUrl],
      [sizes.replaceAll(/"size": "\d+ ml"/g, '"size": null'), sizesUrl],
    ]
  ) {
    assertThrows(() => easycosmetic.parsePage(html, url), PageNotUnderstood);
  }
});
