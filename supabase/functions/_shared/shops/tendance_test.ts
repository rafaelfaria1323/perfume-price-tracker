import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { fixture } from "./fixtures/read.ts";
import { tendance } from "./tendance.ts";

const shop = "https://www.tendance-parfums.com";
const page = (slug: string) => `${shop}/pt/${slug}.html`;
const refill = await fixture("tendance_refill.html");
const refillUrl = page("un-jardin-sous-la-mer-eau-de-toilette-recarga-hermes");
const one = await fixture("tendance_one.html");
const oneUrl = page("spicebomb-extreme-eau-de-parfum-viktor-rolf");
const set = await fixture("tendance_set.html");
const setUrl = page("coffret-the-most-wanted-parfum-azzaro");
const sets = await fixture("tendance_sets.html");
const setsUrl = page("legend-coffret-eau-de-parfum-montblanc");

async function listed(...slugs: string[]) {
  const asked: string[] = [];
  const { products, next } = await tendance.readList((url) => {
    asked.push(url);
    return Promise.resolve(
      `<url><loc>${shop}/pt/marcas</loc></url>` +
        slugs.map((slug) => `<url><loc>${page(slug)}</loc></url>`).join(""),
    );
  }, 0);
  assertEquals([asked, next], [[`${shop}/sitemap-pt.xml`], null]);
  return products;
}

/** "Title | strength gender type" of each address the list takes. */
async function named(...slugs: string[]) {
  return (await listed(...slugs)).map((product) => {
    const name = parseName(product.name!)!;
    return `${name.title} | ${name.concentration} ${name.gender} ${name.offerType}`;
  });
}

Deno.test("Tendance: one request for the whole list", async () => {
  assertEquals(
    await listed("spicebomb-extreme-eau-de-parfum-viktor-rolf"),
    [{ url: oneUrl, name: "viktor rolf spicebomb extreme eau de parfum" }],
  );
  await assertRejects(() => listed(), PageNotUnderstood);
});

Deno.test("Tendance: names, with the house in front", async () => {
  for (
    const [slug, expected] of [
      ["lion-eau-de-parfum-lalique", "Lalique Lion | eau de parfum  bottle"],
      [
        "un-jardin-sous-la-mer-eau-de-toilette-recarga-hermes",
        "Hermes Un Jardin Sous la Mer | eau de toilette  bottle",
      ],
      ["my-way-parfum-recarregavel-armani", "Armani My Way | parfum  bottle"],
      [
        "libre-le-parfum-yves-saint-laurent",
        "Yves Saint Laurent Libre | parfum  bottle",
      ],
      [
        "scandal-le-parfum-eau-de-parfum-jean-paul-gaultier",
        "Jean Paul Gaultier Scandal le Parfum | eau de parfum  bottle",
      ],
      [
        "le-male-le-parfum-jean-paul-gaultier",
        "Jean Paul Gaultier le Male le Parfum | eau de parfum  bottle",
      ],
      [
        "chloe-le-parfum-eau-de-parfum-chloe",
        "Chloe le Parfum | eau de parfum  bottle",
      ],
      [
        "flora-gorgeous-gardenia-eau-de-parfum-intense-gucci",
        "Gucci Flora Gorgeous Gardenia Intense | eau de parfum  bottle",
      ],
      ["her-elixir-de-parfum-burberry", "Burberry Her Elixir | parfum  bottle"],
      [
        "tabac-tabou-extrait-de-parfum-parfum-d-empire",
        "Parfum Dempire Tabac Tabou Extrait | parfum  bottle",
      ],
      [
        "blu-cobalto-i-extrato-de-perfume-storie-veneziane",
        "Storie Veneziane Blu Cobalto I Extrait | parfum  bottle",
      ],
      [
        "the-scent-le-parfum-for-her-hugo-boss",
        "Hugo Boss The Scent For Her | parfum w bottle",
      ],
      [
        "the-scent-him-parfum-hugo-boss",
        "Hugo Boss The Scent | parfum m bottle",
      ],
      [
        "the-scent-her-magnetic-eau-de-parfum-hugo-boss",
        "Hugo Boss The Scent For Her Magnetic | eau de parfum w bottle",
      ],
      [
        "guilty-femme-eau-de-toilette-gucci",
        "Gucci Guilty pour Femme | eau de toilette w bottle",
      ],
      [
        "guilty-pour-homme-parfum-gucci",
        "Gucci Guilty pour Homme | parfum m bottle",
      ],
      [
        "aura-mugler-eau-de-parfum-mugler",
        "Mugler Aura | eau de parfum  bottle",
      ],
      [
        "eau-de-lacoste-l-12-12-blanc-eau-de-parfum-lacoste",
        "Lacoste L 12 12 Blanc | eau de parfum  bottle",
      ],
      [
        "la-petite-robe-noire-flacon-coeur-eau-de-parfum-guerlain",
        "Guerlain la Petite Robe Noire | eau de parfum  bottle",
      ],
      ["nina-le-parfum", "Nina Ricci Nina | parfum  bottle"],
      [
        "dent-de-lait-eau-de-parfum-serge-lutens",
        "Serge Lutens Dent de Lait | eau de parfum  bottle",
      ],
      // The address says one strength, the shop's number another.
      [
        "explorer-extreme-eau-de-parfum-montblanc",
        "Montblanc Explorer Extreme | parfum  bottle",
      ],
      [
        "legend-elixir-eau-de-parfum-montblanc",
        "Montblanc Legend Elixir | parfum  bottle",
      ],
      [
        "boss-bottled-elixir-eau-de-parfum-hugo-boss",
        "Hugo Boss Bottled Elixir | parfum  bottle",
      ],
      [
        "the-scent-her-elixir-eau-de-parfum-hugo-boss",
        "Hugo Boss The Scent For Her Elixir | parfum w bottle",
      ],
      [
        "h24-eau-de-toilette-e-a-sua-recarga-hermes",
        "Hermes H24 | eau de toilette  bottle",
      ],
      [
        "l-heure-bleue-coffret-eau-de-parfum-rouge-g-guerlain",
        "Guerlain Lheure Bleue | eau de parfum  gift_set",
      ],
      [
        "gentleman-society-sport-coffret-eau-de-parfum-100-ml-vaporizador-12-5-ml-givenchy",
        "Givenchy Gentleman Society Sport | eau de parfum  gift_set",
      ],
      [
        "coffret-terre-d-hermes-parfum",
        "Hermes Terre Dhermes | parfum  gift_set",
      ],
      [
        "something-new-eau-de-parfum-new-house",
        "Something New New House | eau de parfum  bottle",
      ],
    ]
  ) {
    assertEquals(await named(slug), [expected], slug);
  }
});

Deno.test("Tendance: a set says its strength, or has a single one", async () => {
  const bottle = "flowerbomb-eau-de-parfum-viktor-rolf";
  const box = "coffret-perfume-flowerbomb-viktor-rolf";
  assertEquals(await named(box, bottle), [
    "Viktor Rolf Flowerbomb | eau de parfum  gift_set",
    "Viktor Rolf Flowerbomb | eau de parfum  bottle",
  ]);
  assertEquals(
    (await named(box, bottle, "flowerbomb-eau-de-toilette-viktor-rolf")).length,
    2,
  );
  // Sold as a parfum only, its set was of the eau de parfum.
  assertEquals(
    await named("coffret-perfume-hero-burberry", "hero-parfum-burberry"),
    ["Burberry Hero | parfum  bottle"],
  );
  assertEquals(
    await named(
      "coffret-perfume-1-million-eau-de-toilette-rabanne",
      "coffret-perfume-goddess-burberry",
    ),
    [
      "Rabanne 1 Million | eau de toilette  gift_set",
      "Burberry Goddess | eau de parfum  gift_set",
    ],
  );
});

Deno.test("Tendance: perfumes of the same name stay apart", async () => {
  assertEquals(
    await named(
      "y-men-eau-de-toilette-yves-saint-laurent",
      "y-femme-eau-de-toilette-yves-saint-laurent",
      "light-blue-femme-eau-de-toilette-dolce-gabbana",
      "light-blue-pour-homme-eau-de-toilette-dolce-gabbana",
    ),
    [
      "Yves Saint Laurent Y | eau de toilette m bottle",
      "Yves Saint Laurent Y | eau de toilette w bottle",
      "Dolce Gabbana Light Blue | eau de toilette w bottle",
      "Dolce Gabbana Light Blue pour Homme | eau de toilette m bottle",
    ],
  );
  // "Ricci Ricci" would count the words of "Nina".
  await assertRejects(
    () =>
      listed(
        "ricci-ricci-eau-de-parfum-nina-ricci",
        "boss-man-eau-de-toilette-hugo-boss",
      ),
    PageNotUnderstood,
  );
});

Deno.test("Tendance: what is no perfume", async () => {
  await assertRejects(
    () =>
      listed(
        "libre-baume-de-parfum-yves-saint-laurent",
        "la-vie-est-belle-lait-de-parfum-nutritif-lancome",
        "flacon-envol-2011-extrait-de-parfum-lalique",
        "starlicious-mist-berry-licorice-eau-de-toilette-mugler",
        "l-homme-coffret-eau-de-toilette-e-2-geis-de-duche-yves-saint-laurent",
        "coffret-miniaturas-5-parfum-lancome",
        "coffret-mascara-hypnose-lancome",
        "eau-dynamisante-clarins",
        "eau-de-gloire-cologne-parfum-d-empire",
      ),
    PageNotUnderstood,
  );
});

const bottle = {
  offerType: "bottle" as const,
  inStock: true,
  contents: null,
};

Deno.test("Tendance: a page with bottles and their refill", () => {
  assertEquals(tendance.parsePage(refill, refillUrl), {
    brand: "HERMÈS",
    offers: [
      {
        ...bottle,
        sku: "471-23-785",
        gtin: "3346130025641",
        sizeMl: 50,
        priceCents: 7200,
      },
      {
        ...bottle,
        sku: "471-23-78A",
        gtin: "3346130025658",
        sizeMl: 100,
        priceCents: 9900,
      },
      {
        ...bottle,
        offerType: "refill",
        sku: "471-23-78C",
        gtin: "3346130025740",
        sizeMl: 200,
        priceCents: 12800,
      },
    ],
    moreUrls: [],
    family: "Wood & Root",
  });
});

Deno.test("Tendance: a single size, sold out", () => {
  const { brand, offers, family } = tendance.parsePage(one, oneUrl);
  assertEquals([brand, family], ["Viktor & Rolf", "Amber & Resin"]);
  assertEquals(offers, [{
    ...bottle,
    sku: "92W-17-235",
    gtin: "3614270659652",
    sizeMl: 50,
    priceCents: 5950,
    inStock: false,
  }]);
});

Deno.test("Tendance: what each gift set holds", () => {
  assertEquals(
    tendance.parsePage(sets, setsUrl).offers.map((offer) => [
      offer.offerType,
      offer.sizeMl,
      offer.contents,
    ]),
    [
      [
        "gift_set",
        100,
        "Vapo 100 ml + 2 Vapos 7,5 ml + Gel douche 100 ml",
      ],
      [
        "gift_set",
        100,
        "Vapo 100 ml + 2 Vapos 7,5 ml + Gel douche 100 ml - édition précédente",
      ],
    ],
  );
  // "Vapo 100 ml + 2 pdts": the description says which.
  const [offer] = tendance.parsePage(set, setUrl).offers;
  assertEquals([offer.offerType, offer.sizeMl, offer.priceCents], [
    "gift_set",
    100,
    8100,
  ]);
  assertEquals(
    offer.contents,
    "Azzaro The Most Wanted Parfum Vapo 100 ml e como OFERTA um Vapo de Sac " +
      "10 ml e um gel de duche 75 ml",
  );
  const unsaid = set.replace("contenance", "other");
  assertEquals(tendance.parsePage(unsaid, setUrl).offers[0].sizeMl, null);
});

Deno.test("Tendance: a bottle with its refill, and a tester", () => {
  const sold = (size: string) => {
    const [offer] =
      tendance.parsePage(one.replace("Vapo 50 ml", size), oneUrl).offers;
    return [offer.offerType, offer.sizeMl, offer.contents];
  };
  // The page of H24: a bottle's address, and the size only in the page's data.
  const duo = one.replace('"size": "Vapo 50 ml",', "").replace(
    "</html>",
    String
      .raw`<script>{\"sku\":\"92W-17-235-36-H24 EDP DUO\",\"name\":\"H24\",` +
      String
        .raw`\"contenance\":\"Vapo 30 ml + Recharge 125 ml\"}</script></html>`,
  );
  const [offer] = tendance.parsePage(duo, oneUrl).offers;
  assertEquals([offer.offerType, offer.sizeMl, offer.contents], [
    "gift_set",
    30,
    "Vapo 30 ml + Recharge 125 ml",
  ]);
  assertEquals(sold("Testeur 100 ml"), ["tester", 100, null]);
});

Deno.test("Tendance: pages that are not understood", () => {
  for (
    const [html, url] of [
      ["<html></html>", oneUrl],
      [one, refillUrl],
      [one.replace("50 ml", ""), oneUrl],
      [one.replaceAll('"EUR"', '"USD"'), oneUrl],
    ]
  ) {
    assertThrows(() => tendance.parsePage(html, url), PageNotUnderstood);
  }
});
