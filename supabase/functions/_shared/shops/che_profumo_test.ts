import { assertEquals, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { cheProfumo, readTitle } from "./che_profumo.ts";

const url =
  "https://www.cheprofumo.com/products/212-vip-tester-eau-de-parfum-donna-80-ml";
const tester = await fixture("che_tester.html");
const list = await fixture("che_list.json");

const named = (title: string, brand = "X") => {
  const read = readTitle(brand, title);
  const parsed = read && parseName(read.name);
  return parsed
    ? [parsed.title, parsed.concentration, parsed.gender, parsed.offerType]
    : null;
};

Deno.test("Che Profumo: a tester with its price, size and barcode", () => {
  assertEquals(cheProfumo.parsePage(tester, url), {
    brand: "CAROLINA HERRERA",
    offers: [{
      sku: "47514046890330",
      gtin: "8411061714799",
      sizeMl: 80,
      offerType: "tester",
      priceCents: 6499,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
  });
});

Deno.test("Che Profumo: Bulgari is written as the other shops do", () => {
  const html = tester.replaceAll("CAROLINA HERRERA", "BULGARI");
  assertEquals(cheProfumo.parsePage(html, url).brand, "BVLGARI");
});

Deno.test("Che Profumo: a tester without its cap says so", () => {
  const html = tester.replaceAll("TESTER", "TESTER (no cap)");
  assertEquals(
    cheProfumo.parsePage(html, url).offers[0].contents,
    "no cap",
  );
});

Deno.test("Che Profumo: a new bottle without its box is a tester", () => {
  const html = tester.replaceAll("- TESTER", "(no scatola)");
  assertEquals(cheProfumo.parsePage(html, url).offers[0].offerType, "tester");
});

Deno.test("Che Profumo: a gift set, its bottle's size and what it holds", () => {
  const html = tester.replaceAll(
    "212 Vip - TESTER Eau de Parfum Donna 80 ml",
    "Cofanetto Yellow Diamond Eau De Toilette 90 ml + Gel Doccia 100 ml + Trousse Cosmetica Donna",
  );
  const [offer] = cheProfumo.parsePage(html, url).offers;
  assertEquals([offer.offerType, offer.sizeMl, offer.contents], [
    "gift_set",
    90,
    "Eau De Toilette 90 ml + Gel Doccia 100 ml + Trousse Cosmetica",
  ]);
  assertEquals(
    readTitle(
      "LATTAFA",
      "Cofanetto Asad - Eau De Parfum 100ml - Deodorante 200ml Uomo",
    ),
    {
      name: "LATTAFA Asad - Eau De Parfum coffret para homem",
      sizeMl: 100,
      contents: "Eau De Parfum 100ml - Deodorante 200ml",
    },
  );
});

Deno.test("Che Profumo: a page we cannot trust is refused, never guessed", () => {
  const bad = [
    "",
    "<html><body>Manutenzione</body></html>",
    tester.replaceAll('"EUR"', '"USD"'),
    tester.replace(/"price" : [\d.]+/, '"price" : 0'),
    // Another product's page, and one that sells more than one thing.
    tester.replaceAll("212-vip-tester", "good-girl-tester"),
    tester.replace(/"offers": \[(\{[^}]*\})/, '"offers": [$1,$1'),
    // What was a perfume when it was listed, and is not one now.
    tester.replaceAll(
      "Eau de Parfum Donna 80 ml",
      "Eau de Parfum Campioncino 2 ml",
    ),
  ];
  for (const html of bad) {
    assertThrows(() => cheProfumo.parsePage(html, url), PageNotUnderstood);
  }
});

Deno.test("Che Profumo: the list, only what is in stock and full size", async () => {
  const asked: string[] = [];
  const get = (at: string) => (asked.push(at), Promise.resolve(list));
  const { products, next } = await cheProfumo.readList(get, 3);
  assertEquals(asked, [
    "https://www.cheprofumo.com/products.json?limit=250&page=4",
  ]);
  assertEquals(next, 4);
  assertEquals(products.map((p) => p.url.split("/products/")[1]), [
    "212-vip-tester-eau-de-parfum-donna-80-ml",
    "eros-flame-tester-eau-de-parfum-uomo-100-ml-copia",
    "cofanetto-yellow-diamond-eau-de-toilette-90ml-gel-doccia-100ml-crema-corpo-100ml-trousse-cosmetica-donna",
  ]);
  assertEquals(parseName(products[0].name!), {
    title: "Carolina Herrera 212 Vip",
    matchKey: "212 carolina herrera vip",
    gender: "w",
    concentration: "eau de parfum",
    offerType: "tester",
  });
});

Deno.test("Che Profumo: the list, one product at a time", async () => {
  const listed = async (change: Record<string, unknown>) => {
    const [product] = JSON.parse(list).products;
    const body = JSON.stringify({ products: [{ ...product, ...change }] });
    const read = await cheProfumo.readList(() => Promise.resolve(body), 0);
    return read.products.length;
  };
  const variant = { available: true };
  assertEquals(await listed({ variants: [variant] }), 1);
  // A few have no type at all.
  assertEquals(await listed({ variants: [variant], product_type: "" }), 1);
  assertEquals(
    await listed({ variants: [variant], product_type: "Makeup Viso" }),
    0,
  );
  assertEquals(await listed({ variants: [variant, variant] }), 0);
  assertEquals(await listed({ variants: [{ available: false }] }), 0);
});

Deno.test("Che Profumo: sold out since it was listed", () => {
  const html = tester.replace(/schema\.org\/InStock/g, "schema.org/OutOfStock");
  assertEquals(html === tester, false);
  assertEquals(cheProfumo.parsePage(html, url).offers[0].inStock, false);
});

Deno.test("Che Profumo: the list ends with an empty page, and nothing else", async () => {
  const read = (body: string) =>
    cheProfumo.readList(() => Promise.resolve(body), 17);
  assertEquals(await read('{"products":[]}'), { products: [], next: null });
  for (const body of ["<html></html>", "{}", '{"products":{}}']) {
    let error: unknown;
    await read(body).catch((e) => error = e);
    assertEquals(error instanceof PageNotUnderstood, true, body);
  }
});

Deno.test("Che Profumo: its names", () => {
  // Only the word after the concentration says for whom it is.
  assertEquals(
    named("Valentino Uomo Eau de Toilette Uomo 100 ml", "VALENTINO"),
    ["Valentino Uomo", "eau de toilette", "m", "bottle"],
  );
  assertEquals(
    named("Ambra - TESTER Eau de Toilette 100 ml Donna", "ETRO"),
    ["Etro Ambra", "eau de toilette", "w", "tester"],
  );
  assertEquals(
    named("Acqua di Giò Parfum - TESTER Parfum Uomo 100 ml", "GIORGIO ARMANI"),
    ["Armani Acqua di Gio", "parfum", "m", "tester"],
  );
  assertEquals(
    named("Lapis Eau De Parfum Intense Unisex adulto 100 ml"),
    ["X Lapis Intense", "eau de parfum", "", "bottle"],
  );
  assertEquals(
    named("Y (no scatola, no cap) Eau de Parfum Uomo 60ml"),
    ["X Y", "eau de parfum", "m", "tester"],
  );
  assertEquals(
    named("Allegra (pack nuovo) ( Ricarica ) Eau de Parfum Donna 100 ml"),
    ["X Allegra", "eau de parfum", "w", "refill"],
  );
  assertEquals(
    named("Gioia Intense Flacone Nuovo - TESTER Eau de Parfum Intense 50 ml"),
    ["X Gioia Intense", "eau de parfum", "", "tester"],
  );
  // A refill has no spray of its own: that matters more than its missing box.
  assertEquals(
    named("Bergamote - Ricarica TESTER Eau de Toilette Donna 100 ml"),
    ["X Bergamote", "eau de toilette", "w", "refill"],
  );
  assertEquals(
    named("Alien - Flacone Ricaricabile Eau de Parfum Donna 90 ml"),
    ["X Alien", "eau de parfum", "w", "bottle"],
  );
  assertEquals(
    named("Angel Etoile Rechargeable Eau de Toilette Donna 100 ml"),
    ["X Angel Etoile", "eau de toilette", "w", "bottle"],
  );
  assertEquals(
    named("Dolly Girl On The Beach Eau de Toilette Donna 50 ml Raro")?.[0],
    "X Dolly Girl On The Beach",
  );
  assertEquals(
    named("Teint De Neige Eau De Parfum Unisex Adulto 100ml"),
    ["X Teint de Neige", "eau de parfum", "", "bottle"],
  );
  // For whom it is comes after the last concentration.
  assertEquals(
    named("Uno Parfum Uomo - TESTER Parfum Donna 50 ml")?.[2],
    "w",
  );
  assertEquals(
    named("Mon Paris edp 50ml + Body Lotion 50ml  Donna Confezione"),
    ["X Mon Paris", "eau de parfum", "w", "gift_set"],
  );
  assertEquals(
    readTitle("X", "Confezione Tova Eau de Parfum 50 ml Donna")?.name,
    "X Tova Eau de Parfum coffret para mulher",
  );
  // One shop's Bulgari is another's Bvlgari.
  assertEquals(
    [
      named("Omnia - TESTER Eau de Parfum Donna 65 ml", "BULGARI")?.[0],
      named("Angel Eau de Parfum Donna 50 ml", "THIERRY MUGLER")?.[0],
      named("YSL Elle Eau de Parfum Donna 50 ml", "YVES SAINT LAURENT")?.[0],
    ],
    ["Bvlgari Omnia", "Mugler Angel", "Yves Saint Laurent Elle"],
  );
});

Deno.test("Che Profumo: a size before the concentration, or twice", () => {
  const size = (title: string) => readTitle("X", title)?.sizeMl;
  assertEquals(size("Olympea Flora - TESTER 80 ml Eau De Parfum Intense"), 80);
  assertEquals(size("Homme - TESTER 110 ml Eau de Toilette Uomo 110 ml"), 110);
  assertEquals(
    size("Bad - TESTER 100ml Eau de Toilette Uomo 125 ml"),
    undefined,
  );
  assertEquals(size("Mist Eau de Parfum Donna 7,5 ml"), undefined);
});

Deno.test("Che Profumo: samples, miniatures, vintage and part-used bottles are left out", () => {
  for (
    const title of [
      "He Wood Eau de Toilette Uomo Campioncino 1,5 ml",
      "Burberrys For Men Miniatura Vintage (no scatola) Eau De Toilette Uomo 5 ml",
      "Allure Eau de Toilette Donna 100 ml Raro Vintage",
      "Libre - TESTER (pieno al 90%) Eau de Parfum Donna 90 ml",
      "Yara Collection Set Eau de Parfum Donna 4 x 5 ml",
      "Madame Lozione Corpo Eau de Parfum Donna 200 ml",
      "Coeur de Eau Deodorante Parfumée Eau de Parfum Donna 100 ml",
      "Classique - TESTER (no cap) pieno al 90% Eau de Toilette Donna 100ml",
      "Light Blue Flacone Vecchio - TESTER Eau de Toilette Donna 100 ml",
      "Essence (scatola leggermente danneggiata) Eau de Toilette Uomo 100 ml",
      // A concentration the app has no word for.
      "Caleche Atomiseur Parfum De Toilette Donna 120 ml",
      "Parfum D'Interieur Boutique - TESTER Eau de Parfum Donna 75 ml",
      "L'Eau By Lait Corporel - TESTER Eau de Parfum Donna 200 ml",
      "Teint Idole Ultra Cushion Eau de Parfum Donna 5 ml",
      "Libre Eau de Parfum Donna",
    ]
  ) assertEquals(named(title), null, title);
});
