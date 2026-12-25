import { assertEquals, assertThrows } from "@std/assert";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { primor } from "./primor.ts";

const url = "https://pt.primor.eu/pt_pt/x-coffret-eau-de-parfum-1.html";
const set = await fixture("primor_set.html");

Deno.test("Primor: every size with its barcode, price and stock", () => {
  const page = primor.parsePage(set, url);
  assertEquals(page.brand, "Carolina Herrera");
  assertEquals(page.moreUrls, []);
  const common = { sizeMl: 80, offerType: "gift_set" as const, contents: null };
  assertEquals(page.offers, [
    {
      sku: "4EF05893",
      gtin: "8411061134559",
      priceCents: 9995,
      inStock: false,
      ...common,
    },
    {
      sku: "4EF06232",
      gtin: "8411061142363",
      priceCents: 10695,
      inStock: true,
      ...common,
    },
    {
      sku: "4EF06233",
      gtin: "8411061145852",
      priceCents: 9995,
      inStock: false,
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
    urls: [
      "https://pt.primor.eu/a-1.html",
      "https://pt.primor.eu/b-2.html?x=1&y=2",
    ],
    next: null,
  });
});
