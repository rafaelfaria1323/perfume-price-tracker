import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { beautytheshop } from "./beautytheshop.ts";
import { fixture } from "./fixtures/read.ts";

const shop = "https://www.beautytheshop.com";
const her = `${shop}/pt/perfume/perfume-de-mulher`;
const him = `${shop}/pt/perfume/perfume-de-homem`;
const one = await fixture("beautytheshop_one.html");
const oneUrl = `${him}/casamorati-fiero-eau-de-parfum-spray-30ml-10`;
const set = await fixture("beautytheshop_set.html");
const setUrl =
  `${him}/versace-eros-pour-homme-eau-de-parfum-spray-100ml-set-3-pieces-16`;
const refill = await fixture("beautytheshop_refill.html");
const refillUrl =
  `${her}/kilian-paris-angels-share-eau-de-parfum-100ml-refill-9`;

async function listed(...urls: string[]) {
  const asked: string[] = [];
  const { products, next } = await beautytheshop.readList((url) => {
    asked.push(url);
    return Promise.resolve(
      urls.map((url) => `<url><loc>${url}</loc></url>`).join(""),
    );
  }, 0);
  assertEquals([asked, next], [[`${shop}/sitemap_pt.xml`], null]);
  return products;
}

/** "Title | strength gender type" of each perfume the list takes. */
async function named(...slugs: string[]) {
  return (await listed(...slugs.map((slug) => `${her}/${slug}`)))
    .flatMap((product) => {
      const name = parseName(product.name!);
      return name
        ? `${name.title} | ${name.concentration} ${name.gender} ${name.offerType}`
        : [];
    });
}

Deno.test("Beauty The Shop: one request for the whole list", async () => {
  assertEquals(
    await listed(
      `${shop}/pt`,
      her,
      oneUrl,
      `${shop}/pt/perfume/fragancias-da-casa/diptyque-roses-eau-de-parfum-190g-9`,
      `${shop}/pt/corpo/banho-e-duche/aesop-eau-de-parfum-180ml-10`,
      `${shop}/pt/perfume/marc-antoine-barrois-b683-eau-de-parfum-spray-100ml-10`,
    ),
    [
      { url: oneUrl, name: "casamorati fiero eau de parfum spray 30ml" },
      {
        url:
          `${shop}/pt/perfume/marc-antoine-barrois-b683-eau-de-parfum-spray-100ml-10`,
        name: "marc antoine barrois b683 eau de parfum spray 100ml",
      },
    ],
  );
  await assertRejects(() => listed(her), PageNotUnderstood);
});

Deno.test("Beauty The Shop: names as the other shops write them", async () => {
  for (
    const [slug, expected] of [
      [
        "kilian-paris-angels-share-eau-de-parfum-100ml-refill-9",
        "Kilian Angels Share | eau de parfum  refill",
      ],
      [
        "kilian-paris-musk-oud-eau-de-parfum-spray-50ml-refillable-9",
        "Kilian Musk Oud | eau de parfum  bottle",
      ],
      [
        "houbigant-paris-quelques-fleurs-royale-eau-de-parfum-spray-100ml-10",
        "Houbigant Quelques Fleurs Royale | eau de parfum  bottle",
      ],
      [
        "quelques-fleurs-royale-eau-de-parfum-spray-100ml-10",
        "Houbigant Quelques Fleurs Royale | eau de parfum  bottle",
      ],
      [
        "monegal-flamenco-eau-de-parfum-spray-50ml-10",
        "Ramon Monegal Flamenco | eau de parfum  bottle",
      ],
      [
        "memo-odeon-eau-de-parfum-spray-75ml-10",
        "Memo Paris Odeon | eau de parfum  bottle",
      ],
      [
        "memo-paris-marfa-eau-de-parfum-spray-75ml-10",
        "Memo Paris Marfa | eau de parfum  bottle",
      ],
      [
        "andy-tauer-golestan-extrait-de-parfum-spray-50ml-10",
        "Tauer Perfumes Golestan Extrait | parfum  bottle",
      ],
      [
        "simone-andreoli-smoke-of-desert-eau-de-parfum-spray-100ml-10",
        "Simone Andreoli Smoke of Desert Intense | eau de parfum  bottle",
      ],
      [
        "simone-andreoli-tulum-eau-de-parfum-intense-spray-100ml-10",
        "Simone Andreoli Tulum Intense | eau de parfum  bottle",
      ],
      [
        "maison-margiela-ideal-one-eau-de-parfum-spray-100ml-10",
        "Maison Margiela Replica Ideal One | eau de parfum  bottle",
      ],
      [
        "maison-margiela-replica-jazz-club-eau-de-toilette-spray-100ml-10",
        "Maison Margiela Replica Jazz Club | eau de toilette  bottle",
      ],
      [
        "sora-dora-ylop-perfume-extract-spray-50ml-10",
        "Sora Dora Ylop Extrait | parfum  bottle",
      ],
      [
        "oman-luxury-hommage-1744-eau-de-parfun-spray-100ml-17",
        "Oman Luxury Hommage 1744 | eau de parfum  bottle",
      ],
      [
        "rochas-eau-de-rochas-eau-de-toilette-spray-100ml15",
        "Rochas Eau de Rochas | eau de toilette  bottle",
      ],
      [
        "jean-paul-gaultier-scandal-le-parfum-eau-de-parfum-intense-spray-100ml-12",
        "Jean Paul Gaultier Scandal pour Homme le Parfum Intense | eau de parfum m bottle",
      ],
      [
        "jean-paul-gaultier-scandal-elixir-parfum-spray-80ml-12",
        "Jean Paul Gaultier Scandal Elixir | parfum w bottle",
      ],
      [
        "jean-paul-gaultier-scandal-elixir-parfum-pour-homme-spray-100ml-14",
        "Jean Paul Gaultier Scandal Elixir pour Homme | parfum m bottle",
      ],
      [
        "carolina-herrera-ch-eau-de-toilette-spray-100ml-set-3-pieces-96",
        "Carolina Herrera Ch | eau de toilette w gift_set",
      ],
      [
        "carolina-herrera-ch-men-eau-de-toilette-spray-100ml-set-3-pieces-85",
        "Carolina Herrera Ch Men | eau de toilette m gift_set",
      ],
      [
        "roja-elixir-pour-femme-essence-de-parfum-spray-100ml-10",
        "Roja Elixir pour Femme | eau de parfum w bottle",
      ],
      [
        "roja-elixir-pour-femme-parfum-spray-50ml-10",
        "Roja Elixir pour Femme | parfum w bottle",
      ],
      [
        "penhaligon-s-changing-constance-eau-de-parfum-intense-spray-75ml-17",
        "Penhaligon S Changing Constance Intense | eau de parfum  bottle",
      ],
      // A size not seen yet may be the other's.
      [
        "jean-paul-gaultier-scandal-le-parfum-eau-de-parfum-intense-spray-80ml-12",
        "Jean Paul Gaultier Scandal le Parfum Intense | eau de parfum  bottle",
      ],
      [
        "jean-paul-gaultier-scandal-intense-eau-de-parfum-spray-100ml-12",
        "Jean Paul Gaultier Scandal Intense | eau de parfum  bottle",
      ],
      [
        "love-in-white-eau-de-perfume-spray-75ml-10",
        "Creed Love In White | eau de parfum  bottle",
      ],
    ]
  ) assertEquals(await named(slug), [expected]);
});

Deno.test("Beauty The Shop: a yearly edition is the same perfume", async () => {
  assertEquals(
    await named(
      "jean-paul-gaultier-le-male-in-blue-eau-de-perfume-spray-75ml-limited-edition-2026-14",
      "rabanne-fame-winter-crush-eau-de-parfum-spray-80ml-limited-edition-26-17",
      "acqua-di-parma-holiday-26-colonia-eau-de-cologne-spray-100ml-set-3-pieces-16",
      "acqua-di-parma-fico-di-amalfi-eau-de-toilette-spray-100ml-summer-2026-17",
      "4711-remix-urban-summer-eau-de-cologne-spray-100ml-17",
    ),
    [
      "Jean Paul Gaultier le Male In Blue | eau de parfum  bottle",
      "Rabanne Fame Winter Crush | eau de parfum  bottle",
      "Acqua di Parma Colonia | eau de cologne  gift_set",
      "Acqua di Parma Fico di Amalfi | eau de toilette  bottle",
      "4711 Remix Urban Summer | eau de cologne  bottle",
    ],
  );
});

Deno.test("Beauty The Shop: samples, small sizes and other things", async () => {
  assertEquals(
    await named(
      "ex-nihilo-blue-talisman-eau-de-parfum-spray-5x7-5ml-17",
      "house-of-helios-3-the-achiever-eau-de-parfum-spray-3x15ml-12",
      "simone-andreoli-vicebomb-eau-de-parfum-spray-7-5ml-12",
      "woha-calahorra-extrait-de-parfum-roll-on-1ml-10",
      "giardini-di-toscana-layering-kit-eau-de-parfum-spray-100ml-10",
      "memo-paris-eaux-de-parfum-gift-set-7x10ml-10",
      "byredo-gypsy-water-hair-perfume-spray-75ml-12",
      // A bottle and another perfume, in one box.
      "lorenzo-pazzaglia-pink-milk-extrait-de-parfum-spray-50ml-special-edition-set-12",
      "kilian-paris-princess-spray-50ml-refillable-9",
    ),
    [],
  );
});

Deno.test("Beauty The Shop: a page is one size", () => {
  assertEquals(beautytheshop.parsePage(one, oneUrl), {
    brand: "CASAMORATI",
    offers: [{
      sku: "358521",
      gtin: "8033488154578",
      sizeMl: 30,
      offerType: "bottle",
      priceCents: 8644,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
    family: "Spice Route",
  });
  const [soldOut] = beautytheshop.parsePage(
    one.replace("/InStock", "/OutOfStock"),
    oneUrl,
  ).offers;
  assertEquals(soldOut.inStock, false);
});

Deno.test("Beauty The Shop: a refill, and the house's usual name", () => {
  const { brand, offers: [offer] } = beautytheshop.parsePage(refill, refillUrl);
  assertEquals(
    [brand, offer.offerType, offer.sizeMl, offer.priceCents],
    ["Kilian", "refill", 100, 29500],
  );
  const { brand: other } = beautytheshop.parsePage(
    one.replace('"CASAMORATI"', '"MONEGAL"'),
    oneUrl,
  );
  assertEquals(other, "Ramon Monegal");
});

Deno.test("Beauty The Shop: what a gift set holds", () => {
  const { offers: [offer] } = beautytheshop.parsePage(set, setUrl);
  assertEquals([offer.offerType, offer.sizeMl, offer.priceCents], [
    "gift_set",
    100,
    9995,
  ]);
  assertEquals(
    offer.contents,
    "Versace Eros Pour Homme Eau De Parfum Spray 100ml + " +
      "Versace Eros Pour Homme Eau De Parfum Spray 10ml + Versace Pouch For Man",
  );
  // Prose is no list.
  const prose = beautytheshop.parsePage(
    set.replace(/\\r\\n.*?"/, `\\r\\n${"Uma fragrância. ".repeat(9)}"`),
    setUrl,
  );
  assertEquals(prose.offers[0].contents, null);
});

Deno.test("Beauty The Shop: refuses what it does not understand", () => {
  for (
    const [html, url] of [
      ["<html></html>", oneUrl],
      [one, refillUrl],
      [one.replace('"EUR"', '"USD"'), oneUrl],
      [one.replace("Spray 30ml", "Spray"), oneUrl],
      [one.replace('"86.44"', '"0"'), oneUrl],
      [one.replace('"sku": 358521', '"sku": null'), oneUrl],
    ]
  ) {
    assertThrows(() => beautytheshop.parsePage(html, url), PageNotUnderstood);
  }
});
