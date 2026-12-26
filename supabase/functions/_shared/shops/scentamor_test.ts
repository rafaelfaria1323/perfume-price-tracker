import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { brandAndName, parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { scentamor } from "./scentamor.ts";

const at = (handle: string) => `https://www.scentamor.de/products/${handle}`;
const sampleUrl = at("mind-games-blockade");
const refillUrl = at("essential-uarfums-rose-magnetic-by-sophie-labbe");
const sample = await fixture("scentamor_sample.html");
const refill = await fixture("scentamor_refill.html");
const list = await fixture("scentamor_list.json");

const read = (body: string) =>
  scentamor.readList(() => Promise.resolve(body), 0);

/** What the list would call a product, from its texts. */
const named = async (
  vendor: string,
  title: string,
  text: string,
  size = "50 ml",
) => {
  const variants = [{ title: size, available: true }];
  const product = { handle: "x", vendor, title, body_html: text, variants };
  const { products } = await read(JSON.stringify({ products: [product] }));
  const perfume = parseName(products[0]?.name ?? "");
  return perfume && [perfume.title, perfume.concentration, perfume.offerType];
};

Deno.test("Scentamor: a bottle, without the sample sold beside it", () => {
  assertEquals(scentamor.parsePage(sample, sampleUrl), {
    brand: "Mind Games",
    offers: [{
      sku: "50645445804316",
      gtin: "0850034671123",
      sizeMl: 100,
      offerType: "bottle",
      priceCents: 27000,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
  });
});

Deno.test("Scentamor: a refill beside the bottle", () => {
  const { offers } = scentamor.parsePage(refill, refillUrl);
  assertEquals(
    offers.map((o) => [o.sizeMl, o.offerType, o.priceCents, o.inStock]),
    [[100, "bottle", 8990, true], [150, "refill", 7990, true]],
  );
});

Deno.test("Scentamor: what a size may be called", () => {
  const sold = (label: string) => {
    const html = sample.replace('"Blockade - 100 ml"', `"Blockade - ${label}"`);
    const [offer] = scentamor.parsePage(html, sampleUrl).offers;
    return [offer.sizeMl, offer.offerType];
  };
  assertEquals(sold("100ml"), [100, "bottle"]);
  assertEquals(sold("50  ml"), [50, "bottle"]);
  assertEquals(sold("10 ml EdP"), [10, "bottle"]);
  assertEquals(sold("10 ml Roller"), [10, "bottle"]);
  assertEquals(sold("Reisegröße 10 ml"), [10, "bottle"]);
  assertEquals(sold("50 ml transparent"), [50, "bottle"]);
  assertEquals(sold("Refill 150 ml EdP"), [150, "refill"]);
  assertEquals(sold("30 ml Refill"), [30, "refill"]);
  for (
    const other of [
      "Abfüllung 2 ml",
      "2 ml (Hersteller Probe)",
      "9 ml",
      "5 x 8,5 ml",
      "3 * 15 ml",
      "37,5 ml",
      "9 g",
      "Ultralove 10 ml",
      "Default Title",
    ]
  ) assertThrows(() => sold(other), PageNotUnderstood, "no size", other);
});

Deno.test("Scentamor: the page of another product, and no product", () => {
  assertThrows(() => scentamor.parsePage(sample, refillUrl), PageNotUnderstood);
  assertThrows(
    () => scentamor.parsePage("<html></html>", sampleUrl),
    PageNotUnderstood,
  );
});

Deno.test("Scentamor: the list says the concentration in its text", async () => {
  const { products, next } = await read(list);
  assertEquals(next, 1);
  // Left out: only a sample in stock, no concentration, a candle, a set.
  assertEquals(products.map(({ name }) => name), [
    "Mind Games Blockade Extrait de Parfum",
    "Essential Parfums Rose Magnetic Eau de Parfum",
    "Wolf Brothers Wisent Eau de Parfum",
    "Fischersund No. 8 Eau de Parfum",
  ]);
  assertEquals(products[0].url, sampleUrl);
  assertEquals(await read('{"products":[]}'), { products: [], next: null });
  await assertRejects(() => read("<html></html>"), PageNotUnderstood);
  await assertRejects(() => read('{"errors":"no"}'), PageNotUnderstood);
});

Deno.test("Scentamor: the names as the other shops write them", async () => {
  assertEquals(
    await named(
      "Initio Parfums",
      "Side Effect",
      "<h2>Initio Parfums Priv&eacute;s – SIDE EFFECT – Eau de Parfum</h2>",
    ),
    ["Initio Side Effect", "eau de parfum", "bottle"],
  );
  assertEquals(
    brandAndName("Initio Side Effect", "Initio"),
    { brand: "Initio", name: "Side Effect" },
  );
  assertEquals(
    await named(
      "Essential Parfums",
      "The Musc Extrait by Calice Becker",
      "<p>Essential Parfums THE MUSC Extrait de Parfum by Calice Becker</p>",
    ),
    ["Essential Parfums The Musc Extrait", "parfum", "bottle"],
  );
  assertEquals(
    await named(
      "X",
      "Y",
      "<h1></h1>\n<p>X&nbsp;Y <b>Eau de</b> Toilette</p>",
      "Refill 50 ml",
    ),
    ["X Y", "eau de toilette", "refill"],
  );
});

Deno.test("Scentamor: no concentration, or two", async () => {
  const told = (title: string, text: string) => named("X", title, text);
  assertEquals(
    await told("Y", "<p>X Y: Tactics</p><p>Eau de Parfum</p>"),
    null,
  );
  assertEquals(await told("Y", "<p>X Y Solid Perfume</p>"), null);
  assertEquals(
    await told("Y", "<p>X Y Eau de Parfum, now an Extrait de Parfum</p>"),
    null,
  );
  // Further down it is an extrait after all.
  assertEquals(
    await told("Y", "<p>X Y Eau de Parfum</p><p>Dieses Extrait de Parfum</p>"),
    null,
  );
  assertEquals(await told("Y Extrait", "<p>X Y Eau de Parfum</p>"), null);
  assertEquals(
    await told("Y Discovery Set", "<p>X Y Eau de Parfum</p>"),
    null,
  );
});

Deno.test("Scentamor: two perfumes of one house are not made one", async () => {
  const told = async (title: string, text: string) =>
    (await named("Houbigant Paris", title, `<h2>${text}</h2>`))?.[0];
  assertEquals(await told("Y", "Y Eau de Parfum"), "Houbigant Y");
  assertEquals(
    await told("Y", "Y Eau de Parfum Extrême"),
    "Houbigant Y Extreme",
  );
  assertEquals(
    await told("Y EX", "Y Eau de Parfum Intense"),
    "Houbigant Y Intense",
  );
  assertEquals(
    await told("Delina Exklusif", "Eau de Parfum"),
    "Houbigant Delina Exclusif",
  );
  // The same words as "Peau de Cuir", of the same house.
  assertEquals(await told("Cuir de Peau", "Eau de Parfum"), undefined);
});

Deno.test("Scentamor: a name that ends in a letter, a house called perfume", async () => {
  assertEquals(
    await named("New Notes", "Mangomina D", "<p>Extrait de Parfum</p>"),
    ["New Notes Mangomina D Extrait", "parfum", "bottle"],
  );
  assertEquals(
    await named("Aura Perfume", "Gwen", "<p>Extrait de Parfum</p>"),
    ["Aura Gwen Extrait", "parfum", "bottle"],
  );
  // It says what it is not.
  assertEquals(
    await named("X", "Y", "<p>Eau de Parfum</p>und kein Extrait de Parfum"),
    ["X Y", "eau de parfum", "bottle"],
  );
});

Deno.test("Scentamor: a bottle with two small ones is a set", async () => {
  const text = "Mind Games MENTOR Extrait de Parfum Set";
  assertEquals(
    await named("Mind Games", "Mentor", `<h2>${text}</h2>`, "100 ml"),
    ["Mind Games Mentor Extrait", "parfum", "gift_set"],
  );
  const html = sample.replace(
    '"name": "Blockade",',
    `"name": "Blockade", "description": "\\n${text}\\nEin Set",`,
  );
  const [offer] = scentamor.parsePage(html, sampleUrl).offers;
  assertEquals([offer.sizeMl, offer.offerType], [100, "gift_set"]);
});
