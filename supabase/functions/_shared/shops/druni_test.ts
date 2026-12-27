import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { druni } from "./druni.ts";
import { fixture } from "./fixtures/read.ts";

const shop = "https://www.druni.pt";
const sizes = await fixture("druni_sizes.html");
const sizesUrl = `${shop}/one-million-black-rabanne-eau-de-parfum-para-hombre`;
const one = await fixture("druni_one.html");
const oneUrl = `${shop}/very-irresistible-givenchy-eau-de-parfum-para-mulher`;
const set = await fixture("druni_set.html");
const setUrl = `${shop}/estuche-fame-50ml-rabanne-eau-de-parfum-para-mulher`;

const HOUSES = "rabanne|armani|gucci|dior|hugo-boss|valentino|dolce-gabbana|" +
  "jean-paul-gaultier|elie-saab|mugler|versace|yves-saint-laurent|" +
  "karl-lagerfeld|lancome|marc-jacobs|issey-miyake|prada|moncler|" +
  "adidas|barbie|flor-de-mayo|sabrina-carpenter";

async function listed(...paths: string[]) {
  const asked: string[] = [];
  const all = [
    ...HOUSES.split("|").map((house) => `marcas/${house}`),
    ...paths,
  ];
  const { products, next } = await druni.readList((url) => {
    asked.push(url);
    return Promise.resolve(
      all.map((path) => `<url><loc>${shop}/${path}</loc></url>`).join(""),
    );
  }, 0);
  assertEquals([asked, next], [[`${shop}/media/sitemap/sitemap_pt.xml`], null]);
  return products;
}

Deno.test("Druni: one request for the whole list", async () => {
  assertEquals(
    await listed(
      "perfumes/homem",
      "one-million-black-rabanne-eau-de-parfum-para-hombre",
    ),
    [{
      url: sizesUrl,
      name: "rabanne one million black eau de parfum para homem",
    }],
  );
  await assertRejects(() => listed("perfumes"), PageNotUnderstood);
});

Deno.test("Druni: names, with the house in front", async () => {
  for (
    const [slug, expected] of [
      [
        "boss-bottled-hugo-boss-eau-toilette-homem",
        "Hugo Boss Bottled | eau de toilette m bottle",
      ],
      [
        "la-nuit-lhomme-eau-toilette-yves-saint-laurent-eau-toilette-homem",
        "Yves Saint Laurent la Nuit Lhomme | eau de toilette m bottle",
      ],
      ["eros-parfum-versace-perfume-homem", "Versace Eros | parfum m bottle"],
      [
        "one-million-parfum-rabanne-eau-parfum-homem",
        "Rabanne 1 Million | parfum m bottle",
      ],
      [
        "le-male-le-parfum-jean-paul-gaultier-eau-parfum-homem",
        "Jean Paul Gaultier le Male le Parfum | eau de parfum m bottle",
      ],
      [
        "le-parfum-elie-saab-eau-parfum-mulher",
        "Elie Saab le Parfum | eau de parfum w bottle",
      ],
      [
        "invictus-elixir-rabanne-parfum-elixir-para-homem",
        "Rabanne Invictus Elixir | parfum m bottle",
      ],
      [
        "alien-extraintense-mugler-eau-de-parfum-intenso-para-mulher",
        "Mugler Alien Extraintense | eau de parfum w bottle",
      ],
      [
        "my-way-intense-refill-armani-recarga-eau-parfum-mulher",
        "Armani My Way Intense | eau de parfum w refill",
      ],
      [
        "phantom-elixir-recar-rabanne-recarga-parfum-homem",
        "Rabanne Phantom Elixir | parfum m refill",
      ],
      [
        "alien-mugler-eau-parfum-recarregavel-mulher",
        "Mugler Alien | eau de parfum w bottle",
      ],
      [
        "estuche-fame-50ml-rabanne-eau-de-parfum-para-mulher",
        "Rabanne Fame | eau de parfum w gift_set",
      ],
      [
        "set-paris-in-love-flor-mayo-eau-parfum-mulher",
        "Flor de Mayo Paris In Love | eau de parfum w gift_set",
      ],
      [
        "olympea-pf-80-ml-rabanne-parfum-mulher",
        "Rabanne Olympea | parfum w bottle",
      ],
      [
        "guilty-man-gucci-eau-de-toilette-para-homem",
        "Gucci Guilty pour Homme | eau de toilette m bottle",
      ],
      [
        "k-by-dg-dolce-gabbana-eau-parfum-homem",
        "Dolce Gabbana K By Dolce Gabbana | eau de parfum m bottle",
      ],
      [
        "vie-est-belle-lancome-eau-parfum-mulher",
        "Lancome la Vie Est Belle | eau de parfum w bottle",
      ],
      [
        "daisy-so-fresh-marc-jacobs-eau-toilette",
        "Marc Jacobs Daisy Eau So Fresh | eau de toilette  bottle",
      ],
      [
        "born-in-roma-intense-valentino-eau-parfum-mulher",
        "Valentino Donna Born In Roma Intense | eau de parfum w bottle",
      ],
      [
        "jadore-parfum-deau-dior-eau-parfum-sem-aacutelcool",
        "Dior Jadore Deau | eau de parfum  bottle",
      ],
      [
        "sauvage-extrait-dior-extrato-de-perfume-para-homem",
        "Dior Sauvage Extrait | parfum m bottle",
      ],
      [
        "new-york-karl-lagerfeld-eau-toilette-homem",
        "Karl Lagerfeld New York | eau de toilette m bottle",
      ],
      [
        "le-sel-new-issey-miyake-eau-parfum-unissex",
        "Issey Miyake le Sel | eau de parfum  bottle",
      ],
      [
        "gold-swiss-arabian-eau-parfum",
        "Gold Swiss Arabian | eau de parfum  bottle",
      ],
      // Its page says "Scandal", and only the text "Scandal Le Parfum".
      [
        "scandal-jean-paul-gaultier-eau-parfum-intense-mulher",
        "Jean Paul Gaultier Scandal le Parfum Intense | eau de parfum w bottle",
      ],
      [
        "scandal-intense-jean-paul-gaultier-eau-de-parfum-para-mulher",
        "Jean Paul Gaultier Scandal Intense | eau de parfum w bottle",
      ],
      [
        "flor-agatha-ruiz-prada-eau-toilette-mulher",
        "Agatha Ruiz de la Prada Flor | eau de toilette w bottle",
      ],
      [
        "recharge-pour-homme-moncler-eau-de-parfum",
        "Moncler pour Homme | eau de parfum m refill",
      ],
      [
        "full-recharge-adidas-eau-de-parfum-para-homem",
        "Adidas Full Recharge | eau de parfum m bottle",
      ],
      [
        "mochila-barbie-barbie-eau-de-toilette-infantil",
        "Barbie | eau de toilette  gift_set",
      ],
      [
        "bottled-beyond-refill-hugo-boss-eau-de-parfum-refil",
        "Hugo Boss Bottled Beyond | eau de parfum  refill",
      ],
      [
        "core-adidas-eau-de-toilette-para-mulheres",
        "Adidas Core | eau de toilette w bottle",
      ],
      [
        "touche-flor-de-mayo-eau-de-parfum-para-homens",
        "Flor de Mayo Touche | eau de parfum m bottle",
      ],
      [
        "my-way-florale-recargable-ep-armani-eau-de-parfum-para-mulher",
        "Armani My Way Florale | eau de parfum w bottle",
      ],
      [
        "born-in-roma-yellow-dream-uomo-valentino-eau-toilette-homem",
        "Valentino Uomo Born In Roma Yellow Dream | eau de toilette m bottle",
      ],
      [
        "cherry-baby-sabrina-carpenter-eau-de-parfum-para-mulher",
        "Sabrina Carpenter Cherry Baby | eau de parfum w bottle",
      ],
    ]
  ) {
    const [product] = await listed(slug);
    const name = parseName(product.name!)!;
    assertEquals(
      `${name.title} | ${name.concentration} ${name.gender} ${name.offerType}`,
      expected,
      slug,
    );
  }
});

Deno.test("Druni: what is no perfume", async () => {
  await assertRejects(
    () =>
      listed(
        "gloss-absolu-le-parfum-kerastase-perfume-para-cabelo",
        "the-ritual-of-jing-parfum-dinterieur-rituals-perfume-casa",
        "crema-solar-spf-50-avene-acabamento-invisivel-sem-perfume",
        "baby-cologne-memories-suavinex-colonia-bebes",
        "mini-miss-dior-parfum-perfume-em-barra-sem-alcool",
        "estuche-barbie-magic-barbie-conjunto-perfume-infantil",
        "calendario-adviento-snow-sentio-eau-de-parfum-para-mulher",
        "le-parfum-max-mara-locao-corporal",
        "les-beiges-palette-regard-chanel-sombras-efeito-natural",
      ),
    PageNotUnderstood,
  );
});

const bottle = {
  offerType: "bottle" as const,
  inStock: true,
  contents: null,
};

Deno.test("Druni: a page with several sizes", () => {
  assertEquals(druni.parsePage(sizes, sizesUrl), {
    brand: "RABANNE",
    offers: [
      {
        ...bottle,
        sku: "1619732",
        gtin: "3349668672974",
        sizeMl: 200,
        priceCents: 9795,
      },
      {
        ...bottle,
        sku: "1619733",
        gtin: "3349668672967",
        sizeMl: 100,
        priceCents: 7195,
      },
      {
        ...bottle,
        sku: "1619734",
        gtin: "3349668672950",
        sizeMl: 50,
        priceCents: 5270,
      },
      {
        ...bottle,
        sku: "1619735",
        gtin: "3349668675241",
        sizeMl: 30,
        priceCents: 3815,
      },
    ],
    moreUrls: [],
  });
});

Deno.test("Druni: a single size is beside the title", () => {
  const [offer] = druni.parsePage(one, oneUrl).offers;
  assertEquals([offer.sizeMl, offer.sku, offer.gtin], [
    80,
    "1699818",
    "3274872485006",
  ]);
  const refillUrl =
    `${shop}/recarga-si-armani-recarga-eau-de-parfum-para-mulher`;
  assertEquals(
    druni.parsePage(one.replaceAll(oneUrl, refillUrl), refillUrl)
      .offers[0].offerType,
    "refill",
  );
});

Deno.test("Druni: a gift set, sold out", () => {
  const [offer] = druni.parsePage(set, setUrl).offers;
  assertEquals(
    [offer.offerType, offer.sizeMl, offer.priceCents, offer.inStock],
    ["gift_set", 50, 5995, false],
  );
  // Not every set says a size.
  const unsaid = set.replaceAll("50ML", "").replaceAll("50 ml", "");
  assertEquals(druni.parsePage(unsaid, setUrl).offers[0].sizeMl, null);
});

Deno.test("Druni: pages that are not understood", () => {
  for (
    const [html, url] of [
      ["<html></html>", oneUrl],
      [one, sizesUrl],
      [one.replace(/80ML/i, ""), oneUrl],
      [one.replaceAll('"EUR"', '"USD"'), oneUrl],
    ]
  ) {
    assertThrows(() => druni.parsePage(html, url), PageNotUnderstood);
  }
});
