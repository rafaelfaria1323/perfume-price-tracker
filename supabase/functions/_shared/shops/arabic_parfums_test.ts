import { assertEquals, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { arabicParfums } from "./arabic_parfums.ts";

const at = "https://arabicparfums.com/products/";
const bottle = await fixture("arabic_bottle.html");
const tester = await fixture("arabic_tester.html");
const list = await fixture("arabic_list.json");

const read = (products: unknown[]) =>
  arabicParfums.readList(
    () => Promise.resolve(JSON.stringify({ products })),
    0,
  );
const [khamrah] = JSON.parse(list).products;
const named = async (change: Record<string, unknown>) => {
  const { products: [product] } = await read([{ ...khamrah, ...change }]);
  const parsed = product && parseName(product.name!);
  return parsed ? [parsed.title, parsed.concentration, parsed.gender] : null;
};

Deno.test("Arabic Parfums: a bottle and a tester", () => {
  assertEquals(arabicParfums.parsePage(bottle, `${at}khamrah-lattafa-100ml`), {
    brand: "LATTAFA",
    offers: [{
      sku: "50553512690003",
      gtin: "6291108737194",
      sizeMl: 100,
      offerType: "bottle",
      priceCents: 2999,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
  });
  const [offer] =
    arabicParfums.parsePage(tester, `${at}purpose-amouage-100ml`).offers;
  assertEquals([offer.offerType, offer.priceCents, offer.gtin], [
    "tester",
    30999,
    null,
  ]);
});

Deno.test("Arabic Parfums: the list of full bottles, the house first", async () => {
  const asked: string[] = [];
  const { products, next } = await arabicParfums.readList(
    (url) => (asked.push(url), Promise.resolve(list)),
    2,
  );
  assertEquals([asked, next], [
    [
      "https://arabicparfums.com/collections/frasco-original/products.json?limit=250&page=3",
    ],
    3,
  ]);
  assertEquals(products[0].url, `${at}khamrah-lattafa-100ml`);
  const titles = products.map((p) => parseName(p.name!)!.title);
  assertEquals(titles.includes("Lattafa Khamrah"), true);
  // Neither its label nor its text says the concentration; and a set whose
  // name does not say it.
  assertEquals(titles.some((t) => /Turathi|Raghba/.test(t)), false);
});

Deno.test("Arabic Parfums: the name wins over the label, the label over the text", async () => {
  assertEquals(
    await named({
      title: "Atlantis Extrait FRENCH AVENUE 100ml",
      vendor: "FRENCH AVENUE",
    }),
    ["French Avenue Atlantis Extrait", "parfum", ""],
  );
  assertEquals(
    await named({
      title: "Lira X 49 Extracto de Perfume Lorinna 50ml",
      vendor: "LORINNA PARIS",
    }),
    ["Lorinna Paris Lira X 49 Extrait", "parfum", ""],
  );
  const text = (body_html: string) => named({ product_type: "", body_html });
  assertEquals((await text("<p>Eau de Parfum</p>"))?.[1], "eau de parfum");
  assertEquals(await text("<p>Eau de Parfum</p><p>Extrait</p>"), null);
  // Of the perfume it resembles, not its own.
  assertEquals(
    await text("<p>Me recuerda a Angels' Share Eau de Parfum</p>"),
    null,
  );
});

Deno.test("Arabic Parfums: for whom, and houses written two ways", async () => {
  assertEquals((await named({ tags: ["Homme Parfums"] }))?.[2], "m");
  assertEquals((await named({ tags: ["Femme Parfums"] }))?.[2], "w");
  assertEquals(
    (await named({
      title: "Marwa ARABIYAT PRESTIGE 100ml TESTER",
      vendor: "ARABIYAT",
    }))?.[0],
    "Arabiyat Prestige Marwa",
  );
  assertEquals(
    (await named({
      title: "Black Phantom BY KILIAN Recargable 50ml",
      vendor: "BY KILIAN",
    }))?.[0],
    "Kilian Black Phantom",
  );
  // Two houses named: which is it?
  assertEquals(
    await named({ title: "Cherry Cola EMIR 75ml", vendor: "PARIS CORNER" }),
    null,
  );
});

Deno.test("Arabic Parfums: samples, sets and what is sold out are left out", async () => {
  for (
    const change of [
      { title: "Khamrah LATTAFA - Muestra 5 ml" },
      { title: "Khamrah LATTAFA 100ml + Deo 50ml" },
      { title: "Khamrah LATTAFA" },
      { variants: [{ available: false }] },
    ]
  ) assertEquals(await named(change), null);
});

Deno.test("Arabic Parfums: a page we cannot trust is refused", () => {
  for (
    const html of [
      "",
      bottle.replace('"EUR"', '"USD"'),
      bottle.replaceAll("khamrah-lattafa-100ml", "asad-lattafa-100ml"),
      bottle.replaceAll("LATTAFA 100ml", "LATTAFA - Muestra 5 ml"),
    ]
  ) {
    assertThrows(
      () => arabicParfums.parsePage(html, `${at}khamrah-lattafa-100ml`),
      PageNotUnderstood,
    );
  }
});

Deno.test("Arabic Parfums: all of the house leaves the name", async () => {
  const title = async (vendor: string, title: string) =>
    (await named({ vendor, title }))?.[0];
  assertEquals(
    await title("ARD AL ZAAFARAN", "Riqqa ARD AL ZAFARAN 100ml"),
    "Ard Al Zaafaran Riqqa",
  );
  assertEquals(
    await title("ANFAR", "Midnight Frost ANFAR LONDON 100ml"),
    "Anfar Midnight Frost",
  );
  assertEquals(
    await title("ARMAF", "Club de Nuit Intense Men ARMAF 105ml"),
    "Armaf Club de Nuit Intense Man",
  );
});

Deno.test("Arabic Parfums: unisex and for him at once is not for him", async () => {
  const tags = ["Unisex Parfums", "Homme Parfums"];
  assertEquals((await named({ tags }))?.[2], "");
  assertEquals((await named({ tags: ["Unisex", "Femme Parfums"] }))?.[2], "");
});
