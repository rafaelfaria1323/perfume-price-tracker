import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { PageGone } from "../fetcher.ts";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { fixture } from "./fixtures/read.ts";
import { listedName, parfumdreams, sizeOf } from "./parfumdreams.ts";

const site = "https://www.parfumdreams.pt";
const libre =
  `${site}/Yves-Saint-Laurent/Fragrancias-de-mulher/Libre/Eau-de-Parfum-Spray/index_86932.aspx`;
const sizes = await fixture("parfumdreams_sizes.html");
const list = await fixture("parfumdreams_list.html");

/** The perfume of a product, as the list says it. */
const named = (
  [house, line, range, version, article, size = ""]: string[],
) => {
  const name = listedName({ house, line, range, version, article, size });
  const perfume = name && parseName(name);
  return perfume &&
    [perfume.title, perfume.concentration, perfume.gender, perfume.offerType]
      .join(", ");
};

Deno.test("Parfumdreams: bottles, refills and sets on one page", () => {
  const { brand, offers, moreUrls } = parfumdreams.parsePage(sizes, libre);
  assertEquals([brand, moreUrls], ["Yves Saint Laurent", []]);
  assertEquals(
    offers.map((
      o,
    ) => [o.sizeMl, o.offerType, o.priceCents, o.inStock, o.contents]),
    [
      [30, "bottle", 4821, true, null],
      [50, "bottle", 6926, true, null],
      [90, "bottle", 9421, true, null],
      [100, "refill", 8036, true, null],
      [
        30,
        "gift_set",
        22295,
        true,
        "Libre Eau de Parfum Spray 30 ml + Refill 100 ml",
      ],
      [150, "bottle", 12298, false, null],
    ],
  );
  assertEquals([offers[0].sku, offers[0].gtin], ["289686", "3614272648401"]);
});

Deno.test("Parfumdreams: what a size may be called", () => {
  const type = (
    label: string,
    product = "Prada Paradoxe Eau de Parfum Spray",
  ) => {
    const size = sizeOf(product, label);
    return size && [size.sizeMl, size.offerType];
  };
  assertEquals(type("50 ml"), [50, "bottle"]);
  assertEquals(type("Recarregável / 50 ml"), [50, "bottle"]);
  assertEquals(type("Tamanho de viagem / 10 ml"), [10, "bottle"]);
  assertEquals(type("Recarga / 100 ml"), [100, "refill"]);
  assertEquals(type("100 ml", "Gaultier Divine Eau de Parfum Refill"), [
    100,
    "refill",
  ]);
  assertEquals(type("Eau de Parfum 50 ml + Body Lotion 50 ml / 1 Stk."), [
    50,
    "gift_set",
  ]);
  assertEquals(type("Eau de Parfum 100 ml + 2x Travel Spray 10 ml / 120 ml"), [
    100,
    "gift_set",
  ]);
  assertEquals(type("Libre Eau de Parfum 30 ml + Refill 100 ml / 1 Stk."), [
    30,
    "gift_set",
  ]);
  for (
    const other of [
      "7.5 ml",
      "5 ml",
      "1 Stk.",
      "Your Power / 50 ml",
      "Libre Eau de Parfum 50 ml + MYSLF Eau de Parfum 60 ml / 1 Stk.",
      "Malibu 1,7 ml + Moorea 1,7 ml / 1 Stk.",
    ]
  ) assertEquals(type(other), null, other);
});

/** A page with one size. */
const page = (label: string, availability: string, price: unknown = 30) =>
  `<script type="application/ld+json">${
    JSON.stringify([{
      "@type": "ProductGroup",
      name: "Yves Saint Laurent Libre",
      url: libre,
      brand: { name: "Yves Saint Laurent" },
      hasVariant: [{
        sku: "1",
        name: `Yves Saint Laurent Libre ${label}`,
        offers: {
          price,
          priceCurrency: "EUR",
          availability: `https://schema.org/${availability}`,
        },
      }],
    }])
  }</script>`;
const read = (html: string, url = libre) => () =>
  parfumdreams.parsePage(html, url);

Deno.test("Parfumdreams: nothing to buy is gone, what we cannot read is not", () => {
  assertThrows(read(page("5 ml", "InStock")), PageGone);
  assertThrows(read(page("Your Power / 50 ml", "OutOfStock")), PageGone);
  assertThrows(
    read(page("Your Power / 50 ml", "InStock")),
    PageNotUnderstood,
    "no size",
  );
  assertThrows(read(page("50 ml", "InStock", 0)), PageNotUnderstood, "price");
  assertThrows(read("<html></html>"), PageNotUnderstood, "no product");
  assertThrows(
    read(sizes, `${site}/other/index_1.aspx`),
    PageNotUnderstood,
    "the page of",
  );
});

Deno.test("Parfumdreams: a range and a version make a name together", () => {
  assertEquals(
    named([
      "GIVENCHY",
      "Fragrâncias de mulher",
      "IRRESISTIBLE",
      "Very Floral",
      "Eau de Parfum Spray",
    ]),
    "Givenchy Irresistible Very Floral, eau de parfum, w, bottle",
  );
  assertEquals(
    named([
      "GUERLAIN",
      "Fragrâncias de mulher",
      "Aqua Allegoria",
      "Florabloom",
      "Eau de Toilette Spray - recarregável",
    ]),
    "Guerlain Aqua Allegoria Florabloom, eau de toilette, w, bottle",
  );
});

Deno.test("Parfumdreams: a range that only groups perfumes is left out", () => {
  const cases: [string[], string][] = [
    [[
      "Jean Paul Gaultier",
      "Perfumes para homem",
      "Les Males",
      "Le Male",
      "Parfum",
    ], "Jean Paul Gaultier le Male, parfum, m, bottle"],
    [
      ["Montale", "Fragrâncias", "Oud", "Dark Vanilla", "Eau de Parfum Spray"],
      "Montale Paris Dark Vanilla, eau de parfum, , bottle",
    ],
    [[
      "XERJOFF",
      "Collections",
      "Vibe Collection",
      "Erba Pura",
      "Eau de Parfum Spray",
    ], "Xerjoff Erba Pura, eau de parfum, , bottle"],
    // The version is a whole name.
    [
      ["Azzaro", "Perfumes para homem", "Wanted", "The Most Wanted", "Parfum"],
      "Azzaro The Most Wanted, parfum, m, bottle",
    ],
    [[
      "Dsquared2",
      "Perfumes para homem",
      "ICON Pour Homme",
      "Icon Dude",
      "Eau de Parfum Spray",
    ], "Dsquared2 Icon Dude, eau de parfum, m, bottle"],
    // Some of these houses' perfumes have no range.
    [[
      "XERJOFF Casamorati",
      "Fragrâncias unissexo",
      "Lira",
      "",
      "Eau de Parfum Spray",
    ], "Casamorati Lira, eau de parfum, , bottle"],
  ];
  for (const [said, name] of cases) assertEquals(named(said), name);
});

Deno.test("Parfumdreams: the concentration in its words and slips", () => {
  const cases: [string, string][] = [
    [
      "Água de perfume em spray - recarregável",
      "Prada Paradoxe, eau de parfum, , bottle",
    ],
    ["Eau de Pafum Spray", "Prada Paradoxe, eau de parfum, , bottle"],
    ["Toilet Water Spray", "Prada Paradoxe, eau de toilette, , bottle"],
    ["Colónia Intensa", "Prada Paradoxe Intense, eau de cologne, , bottle"],
    ["Perfume", "Prada Paradoxe, parfum, , bottle"],
    [
      "Spray Eau de Parfum intenso",
      "Prada Paradoxe Intense, eau de parfum, , bottle",
    ],
    ["Extrait de Parfum Spray", "Prada Paradoxe Extrait, parfum, , bottle"],
  ];
  for (const [article, name] of cases) {
    assertEquals(
      named(["Prada", "Collections", "Paradoxe", "", article]),
      name,
    );
  }
  // It says how strong it is already.
  assertEquals(
    named(["Hugo Boss", "", "BOSS Bottled", "Absolu", "Perfume Intense Spray"]),
    "Hugo Boss Bottled Absolu, parfum, , bottle",
  );
});

Deno.test("Parfumdreams: names it translates", () => {
  assertEquals(
    named([
      "Gucci",
      "",
      "Gucci Flora",
      "Linda gardénia",
      "Eau de Parfum Spray",
    ]),
    "Gucci Flora Gorgeous Gardenia, eau de parfum, , bottle",
  );
  assertEquals(
    named([
      "Mercedes Benz Perfume",
      "",
      "Club",
      "Preto",
      "Eau de Toilette Spray",
    ]),
    "Mercedes Benz Club Black, eau de toilette, , bottle",
  );
});

Deno.test("Parfumdreams: sets, by the first thing in them", () => {
  const cases: [string[], string | null][] = [
    [[
      "Lancôme",
      "Fragrâncias femininas",
      "Idôle",
      "",
      "Conjunto de presente",
      "Eau de Parfum 50 ml + Body Lotion 50 ml",
    ], "Lancome Idole, eau de parfum, w, gift_set"],
    [[
      "Prada",
      "Perfumes para homem",
      "Luna Rossa",
      "",
      "Luna Rossa Ocean Set",
      "Eau de Parfum Spray 50 ml + Travel Spray 10 ml",
    ], "Prada Luna Rossa Ocean, eau de parfum, m, gift_set"],
    [[
      "Marc Jacobs",
      "",
      "Daisy Wild",
      "",
      "Bundle",
      "Eau de Parfum em spray de 50 ml + Eau de Parfum em spray de 10 ml",
    ], "Marc Jacobs Daisy Wild, eau de parfum, , gift_set"],
    // Two perfumes, some to try, a set that does not say what is in it.
    [[
      "Yves Saint Laurent",
      "",
      "Libre",
      "",
      "Pacote",
      "Libre Eau de Parfum Spray 50 ml + MYSLF Eau de Parfum Spray 60 ml",
    ], null],
    [[
      "Roberto Ugolini",
      "",
      "17 Rosso",
      "",
      "Discovery Set",
      "17 Rosso 2 ml + 4 Rosso 2 ml",
    ], null],
    [[
      "LENGLING MUNICH",
      "",
      "No 8 Apéro",
      "",
      "Travel Refill Set",
      "Extrait de Parfum",
    ], null],
  ];
  for (const [said, name] of cases) assertEquals(named(said), name);
});

Deno.test("Parfumdreams: what is left out", () => {
  for (
    const said of [
      ["Narciso Rodriguez", "", "for her", "", "Hair Mist"],
      ["Kérastase", "", "Chronologiste", "Óleo capilar", "L'Huile de Parfum"],
      ["Dolce&Gabbana", "", "Light Blue", "", "Alcohol Free Perfume Gel"],
      // It does not say which one.
      ["Zarkoperfume", "", "Classic Collection", "", "Eau de Parfum Spray"],
      ["NISHANE", "", "Prestige", "", "Extrait de Parfum"],
      [
        "Mercedes Benz Perfume",
        "",
        "Sign",
        "",
        "Eau de Parfum Spray",
        "Your Power",
      ],
    ]
  ) assertEquals(named(said), null, said.join());
});

Deno.test("Parfumdreams: a page of the list", async () => {
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(list));
  const { products, next } = await parfumdreams.readList(get, 0);
  assertEquals(asked, [`${site}/Perfumes/Perfumes-para-mulher/Perfumes`]);
  assertEquals(next, 2);
  // Left out: a hair mist.
  assertEquals(products, [
    {
      url:
        `${site}/Yves-Saint-Laurent/Fragrancias-de-mulher/Libre/Eau-de-Parfum-Spray/index_142412.aspx`,
      name: "Yves Saint Laurent Libre Berry Crush Eau de Parfum para mulher",
    },
    {
      url:
        `${site}/Jean-Paul-Gaultier/Perfumes-para-homem/Les-Males/Eau-de-Toilette-Spray/index_17304.aspx`,
      name: "Jean Paul Gaultier Le Male Eau de Toilette para homem",
    },
    {
      url:
        `${site}/Montale/Fragrancias/Oud/Eau-de-Parfum-Spray/index_97684.aspx`,
      name: "Montale Paris Dark Vanilla Eau de Parfum",
    },
    {
      url:
        `${site}/Prada/Perfumes-para-homem/Luna-Rossa/Luna-Rossa-Ocean-Set/index_146887.aspx`,
      name: "Prada Luna Rossa Ocean Eau de Parfum coffret para homem",
    },
  ]);
});

Deno.test("Parfumdreams: from list to list, and past one that is gone", async () => {
  const last = list.replace(/<a [^>]*rel="next".*/, "");
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(last));
  assertEquals((await parfumdreams.readList(get, 60)).next, 101);
  assertEquals((await parfumdreams.readList(get, 101)).next, 201);
  assertEquals((await parfumdreams.readList(get, 301)).next, null);
  assertEquals(asked[0], `${site}/Perfumes/Perfumes-para-mulher/Perfumes?p=60`);
  const gone = () => Promise.reject(new PageGone("x"));
  assertEquals(await parfumdreams.readList(gone, 1), {
    products: [],
    next: 101,
  });
  await assertRejects(() => parfumdreams.readList(gone, 301), PageGone);
  await assertRejects(
    () => parfumdreams.readList(() => Promise.resolve("<html></html>"), 1),
    PageNotUnderstood,
  );
});

Deno.test("Parfumdreams: a barcode of 12 digits is one too", () => {
  const american = sizes.replace(
    '"gtin13": "3614272648401"',
    '"gtin12": "022548445563"',
  );
  const { offers } = parfumdreams.parsePage(american, libre);
  assertEquals(offers[0].gtin, "0022548445563");
});

Deno.test("Parfumdreams: different perfumes stay apart", () => {
  const classic = ["Baldessarini", "Perfumes para homem", "Classic", ""];
  assertEquals(
    named([...classic, "Eau de Cologne Spray"]),
    "Baldessarini Classic, eau de cologne, m, bottle",
  );
  assertEquals(
    named([...classic, "Eau de Cologne Spray Concentré"]),
    "Baldessarini Classic Concentree, eau de cologne, m, bottle",
  );
  assertEquals(
    named([
      "Jean Paul Gaultier",
      "",
      "Scandal",
      "Scandal Absolu",
      "Spray Parfum Concentré",
    ]),
    "Jean Paul Gaultier Scandal Absolu, parfum, , bottle",
  );
  // Three scents, and the shop does not say which is which.
  assertEquals(
    named(["Otto Kern", "", "Royal Addiction", "", "Eau de Parfum Spray"]),
    null,
  );
});

Deno.test("Parfumdreams: Clinique's Perfume Spray is an Eau de Parfum", () => {
  assertEquals(
    named(["Clinique", "Aroma", "Happy", "", "Perfume Spray"]),
    "Clinique Happy, eau de parfum, , bottle",
  );
});

Deno.test("Parfumdreams: a word both parts say is said once", () => {
  const cases: [string[], string][] = [
    [
      ["Versace", "", "Eros Energy", "Energy", "Eau de Parfum Spray"],
      "Versace Eros Energy, eau de parfum, , bottle",
    ],
    [[
      "Hugo Boss",
      "",
      "BOSS Bottled",
      "Bottled Beyond",
      "Eau de Toilette Intense",
    ], "Hugo Boss Bottled Beyond Intense, eau de toilette, , bottle"],
    [[
      "Moschino",
      "",
      "Toy 2 Bubble Gum",
      "Pastilha elástica",
      "Eau de Toilette Spray",
    ], "Moschino Toy 2 Bubble Gum, eau de toilette, , bottle"],
    [[
      "MUGLER",
      "",
      "Alien",
      "Extraintense",
      "Eau de Parfum Spray Intense - recarregável",
    ], "Mugler Alien Extraintense, eau de parfum, , bottle"],
  ];
  for (const [said, name] of cases) assertEquals(named(said), name);
});

Deno.test("Parfumdreams: a private collection is a name, a section a gender", () => {
  assertEquals(
    named([
      "Estée Lauder",
      "Fragrâncias de mulher",
      "Private Collection",
      "",
      "Eau de Parfum Spray",
    ]),
    "Estee Lauder Private Collection, eau de parfum, w, bottle",
  );
  assertEquals(
    named([
      "SISLEY",
      "Fragrâncias",
      "Fragrâncias de mulher",
      "Soir d'Orient",
      "Eau de Parfum Spray",
    ]),
    "Sisley Soir Dorient, eau de parfum, w, bottle",
  );
});
