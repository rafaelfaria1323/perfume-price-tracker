import { assertEquals, assertThrows } from "@std/assert";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { primor } from "./primor.ts";

const url = "https://pt.primor.eu/pt_pt/x-coffret-eau-de-parfum-152472.html";
const set = await fixture("primor_set.html");

Deno.test("Primor: every size with its barcode, price and stock", () => {
  const page = primor.parsePage(set, url);
  assertEquals(page.brand, "Carolina Herrera");
  assertEquals(page.moreUrls, []);
  const common = { sizeMl: 80, offerType: "gift_set" as const };
  assertEquals(page.offers, [
    {
      sku: "4EF05893",
      gtin: "8411061134559",
      priceCents: 9995,
      inStock: false,
      contents: null,
      ...common,
      sizeMl: null,
    },
    {
      sku: "4EF06232",
      gtin: "8411061142363",
      priceCents: 10695,
      inStock: true,
      contents: "EDP 80 ML + Mini + Regalo",
      ...common,
    },
    {
      sku: "4EF06233",
      gtin: "8411061145852",
      priceCents: 9995,
      inStock: false,
      contents: "EDP 80 ML + Elixir 100 ML + Mini",
      ...common,
    },
  ]);
});

Deno.test("Primor: a page with one set says what it contains", () => {
  const one = `<script type="application/ld+json">${
    JSON.stringify({
      "@type": "Product",
      name: "Power of You Eau de Parfum Estojo de presente",
      description:
        "Este estojo inclui Eau de Parfum 90 ml e Eau de Parfum 10 mlO acorde floral.",
      brand: { name: "Armani" },
      offers: {
        sku: "A",
        price: "84.46",
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      },
    })
  }</script>`;
  const [offer] = primor.parsePage(one, url).offers;
  assertEquals(offer.priceCents, 8446);
  assertEquals(offer.contents, "Eau de Parfum 90 ml e Eau de Parfum 10 ml");
  assertEquals(
    [offer.sizeMl, offer.gtin],
    [null, null],
    "no size data on this page",
  );
});

Deno.test("Primor: a page we cannot trust is refused, never guessed", () => {
  const bad = [
    "",
    "<html><body>Manutenção</body></html>",
    set.replaceAll('"price": 106.95', '"price": 0'),
    set.replaceAll('"price": 106.95', '"price": null'),
    set.replaceAll('"EUR"', '"PLN"'),
    '<script type="application/ld+json">{ broken</script>',
  ];
  for (const html of bad) {
    assertThrows(() => primor.parsePage(html, url), PageNotUnderstood);
  }
});

Deno.test("Primor: the list is one file", async () => {
  const xml = "<urlset><url><loc>https://pt.primor.eu/a-1.html</loc></url>" +
    "<url><loc> https://pt.primor.eu/b-2.html?x=1&amp;y=2 </loc></url></urlset>";
  assertEquals(await primor.readList(() => Promise.resolve(xml), 0), {
    products: [
      { url: "https://pt.primor.eu/a-1.html" },
      { url: "https://pt.primor.eu/b-2.html?x=1&y=2" },
    ],
    next: null,
  });
});

const libre =
  "https://pt.primor.eu/pt_pt/yves-saint-laurent-libre-eau-de-parfum-111829.html";
const selector = await fixture("primor_selector.html");

Deno.test("Primor: a page with prices only in its size selector", () => {
  const page = primor.parsePage(selector, libre);
  assertEquals(page.brand, "Yves Saint Laurent");
  const offers = page.offers.map((
    o,
  ) => [o.sku, o.gtin, o.sizeMl, o.offerType, o.priceCents]);
  assertEquals(offers, [
    ["4AF05712", "3614272648401", 30, "bottle", 4754],
    ["4AF05713", "3614272648418", 50, "bottle", 6164],
    ["4AF05785", offers[2][1], 90, "bottle", 8113],
    ["4AF06665", offers[3][1], 150, "bottle", 9694],
    // Only the selector says that these 100 ml are a refill.
    ["4AF07990", offers[4][1], 100, "refill", 7995],
  ]);
  assertEquals(
    page.offers.every((o) => o.inStock && o.gtin?.length === 13),
    true,
  );
});

Deno.test("Primor: the selector must be this product's and in euros", () => {
  for (
    const html of [
      selector.replaceAll("111829", "5"),
      selector.replaceAll("€", "zł"),
    ]
  ) {
    assertThrows(() => primor.parsePage(html, libre), PageNotUnderstood);
  }
});

Deno.test("Primor: 9999 is how the shop writes that there is no price", () => {
  const skus = (html: string, at: string) =>
    primor.parsePage(html, at).offers.map((o) => o.sku);
  assertEquals(skus(set.replaceAll("106.95", "9999"), url), [
    "4EF05893",
    "4EF06233",
  ]);
  assertEquals(skus(selector.replaceAll("47.54", "9998"), libre).length, 4);
});

Deno.test("Primor: a page with one item and no reference uses the page's number", () => {
  const one = `<script type="application/ld+json">${
    JSON.stringify([{
      "@type": "Product",
      name: "Coffret Boss Bottled Eau de Toilette",
      offers: {
        price: 59.95,
        priceCurrency: "EUR",
        availability: "https://schema.org/OutOfStock",
      },
    }, { "@type": "gs1:Product", "gs1:gtin": "3616305439444" }])
  }</script>`;
  const [offer] =
    primor.parsePage(one, "https://pt.primor.eu/pt_pt/x-115893.html").offers;
  assertEquals([offer.sku, offer.gtin, offer.priceCents, offer.inStock], [
    "115893",
    "3616305439444",
    5995,
    false,
  ]);
});

Deno.test("Primor: the size of a set is its main bottle's, or unknown", () => {
  const mixed = set.replaceAll(
    "EDP 80 ML + Mini + Regalo",
    "EDP 50 ML + Gel 300 ML",
  );
  assertEquals(primor.parsePage(mixed, url).offers.map((o) => o.sizeMl), [
    null,
    50,
    80,
  ]);
});

Deno.test("Primor: another product's page is refused", () => {
  const other = url.replace("152472", "7");
  assertThrows(() => primor.parsePage(set, other), PageNotUnderstood);
});
