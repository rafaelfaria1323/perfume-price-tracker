import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { brandAndName, parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageGone } from "../fetcher.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { parfumgroup, sizeOf } from "./parfumgroup.ts";

const at = (handle: string) => `https://parfumgroup.de/products/${handle}`;
const versionsUrl = at("dolce-gabbana-anthology-limperatrice-eau-de-toilette");
const setsUrl = at("mugler-angel-eau-de-parfum");
const versions = await fixture("parfumgroup_versions.html");
const sets = await fixture("parfumgroup_sets.html");
const list = await fixture("parfumgroup_list.json");

const read = (body: string) =>
  parfumgroup.readList(() => Promise.resolve(body), 0);

/** What the list would call a product. */
const named = async (title: string, tags: string[] = [], size = "50 ml") => {
  const variants = [{ title: size, available: true }];
  const product = { handle: "x", title, tags, variants };
  const { products } = await read(JSON.stringify({ products: [product] }));
  const perfume = parseName(products[0]?.name ?? "");
  return perfume &&
    [perfume.title, perfume.concentration, perfume.gender, perfume.offerType];
};

Deno.test("ParfumGroup: the sizes of a page, without the old version", () => {
  const { brand, offers, moreUrls } = parfumgroup.parsePage(
    versions,
    versionsUrl,
  );
  assertEquals([brand, moreUrls], ["Dolce & Gabbana", []]);
  assertEquals(offers.map((o) => [o.sizeMl, o.inStock]), [
    [50, false],
    [100, true],
  ]);
  assertEquals(offers[1], {
    sku: "46383973826851",
    gtin: "8057971182053",
    sizeMl: 100,
    offerType: "bottle",
    priceCents: 4029,
    inStock: true,
    contents: null,
  });
});

Deno.test("ParfumGroup: bottles, refills and sets on one page", () => {
  const { offers } = parfumgroup.parsePage(sets, setsUrl);
  assertEquals(offers.map((o) => [o.sizeMl, o.offerType, o.contents]), [
    // "Nachfüllbar": it can be refilled, and is a bottle.
    [15, "bottle", null],
    [25, "gift_set", "25 ml Nachfüllbar + 50 ml Körperlotion + Tasche"],
    [25, "bottle", null],
    [100, "refill", null],
  ]);
});

Deno.test("ParfumGroup: what a size may be called", () => {
  const type = (label: string) => {
    const size = sizeOf(label);
    return size && [size.sizeMl, size.offerType];
  };
  assertEquals(type("75ml"), [75, "bottle"]);
  assertEquals(type("100  ml / New Vision"), [100, "bottle"]);
  assertEquals(type("30 ml / Nahfüllbar"), [30, "bottle"]);
  assertEquals(type("150 ml / Nachfül\u00adlung"), [150, "refill"]);
  // As the shop has it once, garbled.
  assertEquals(type("30 ml / NachÂ\u00adfülÂ\u00adlung"), [30, "refill"]);
  assertEquals(type("125 ml Nachfüllpackung"), [125, "refill"]);
  assertEquals(type("80 ml + 4 ml Travel Spray"), [80, "gift_set"]);
  assertEquals(type("EDT 100 ml + 30 ml"), [100, "gift_set"]);
  for (
    const other of [
      "1.5 ml Sample",
      "10 ml Sample",
      "7 ml",
      "100 ml / Alte Vision",
      "50 ml Jewel Charms / Alte Vision",
      "2 x 30 ml",
      "Set 2 x 50 ml",
      "Set 30 ml X 2",
      "190 g",
      "Set 13 Stk.",
      "",
    ]
  ) assertEquals(type(other), null, other);
});

Deno.test("ParfumGroup: sold out at 0 € is left out, on sale it is an error", () => {
  const free = versions.replace('"price": 45.99', '"price": 0.0');
  assertEquals(
    parfumgroup.parsePage(free, versionsUrl).offers.map((o) => o.sizeMl),
    [100],
  );
  const wrong = versions.replace('"price": 40.29', '"price": 0.0');
  assertThrows(
    () => parfumgroup.parsePage(wrong, versionsUrl),
    PageNotUnderstood,
    "price",
  );
});

Deno.test("ParfumGroup: nothing left to buy is sold out, not unreadable", () => {
  const page = (label: string, price: number, availability: string) => {
    const url = versionsUrl.replace("https://parfumgroup.de", "") +
      "?variant=1";
    const offers = [{
      name: label,
      price,
      priceCurrency: "EUR",
      availability: `https://schema.org/${availability}`,
      url,
    }];
    const product = { "@type": "Product", name: "X", offers };
    const html = `<script type="application/ld+json">${
      JSON.stringify(product)
    }</script>`;
    return () => parfumgroup.parsePage(html, versionsUrl);
  };
  assertThrows(page("100 ml", 0, "OutOfStock"), PageGone);
  assertThrows(page("1.8 ml", 3, "InStock"), PageGone);
  assertThrows(page("10 ml Sample", 3, "InStock"), PageGone);
  assertThrows(page("50 ml / Alte Vision", 30, "InStock"), PageGone);
  // For sale under a label we cannot read: someone has to look.
  assertThrows(page("Groß", 30, "InStock"), PageNotUnderstood, "no size");
});

Deno.test("ParfumGroup: the page of another product, and no product", () => {
  assertThrows(
    () => parfumgroup.parsePage(versions, setsUrl),
    PageNotUnderstood,
  );
  assertThrows(
    () => parfumgroup.parsePage("<html></html>", setsUrl),
    PageNotUnderstood,
  );
});

Deno.test("ParfumGroup: the list", async () => {
  const { products, next } = await read(list);
  assertEquals(next, 1);
  // Left out: a gift set product, a hair perfume, "Hugo Boss Woman".
  assertEquals(products, [
    {
      url: at("paco-rabanne-1-million-eau-de-toilette"),
      name: "Rabanne 1 Million Eau de Toilette coffret para homem",
    },
    {
      url: at("donna-karan-dkny-be-delicious-eau-de-parfum"),
      name: "DKNY Be Delicious Eau de Parfum para mulher",
    },
    {
      url: at("by-kilian-angels-share-eau-de-parfum"),
      name: "Kilian Angels' Share Eau de Parfum",
    },
    {
      url: at("jo-malone-london-cypress-grapevine-cologne-intense"),
      name: "Jo Malone Cypress & Grapevine Eau de Cologne Intense",
    },
  ]);
  assertEquals(await read('{"products":[]}'), { products: [], next: null });
  await assertRejects(() => read("<html></html>"), PageNotUnderstood);
  await assertRejects(() => read('{"errors":"no"}'), PageNotUnderstood);
});

Deno.test("ParfumGroup: where a page of the list is", async () => {
  const asked: string[] = [];
  const get = (url: string) => {
    asked.push(url);
    return Promise.resolve('{"products":[]}');
  };
  await parfumgroup.readList(get, 3);
  assertEquals(asked, [
    "https://parfumgroup.de/collections/parfum/products.json?limit=250&page=4",
  ]);
});

Deno.test("ParfumGroup: the names as the other shops write them", async () => {
  assertEquals(await named("Lanvin Eclat d`Arpège Eau de Parfum"), [
    "Lanvin Eclat Darpege",
    "eau de parfum",
    "",
    "bottle",
  ]);
  const title = async (written: string) => (await named(written))?.[0];
  assertEquals(
    await title("Xerjoff Casamorati 1888 Lira Eau de Parfum"),
    "Casamorati Lira",
  );
  assertEquals(
    await title("Xerjoff 1861 Naxos Eau de Parfum"),
    "Xerjoff Naxos",
  );
  assertEquals(
    await title("Roberto Cavalli Uomo New Vision Eau de Toilette"),
    "Roberto Cavalli Uomo",
  );
  assertEquals(
    await title("Donna Karan DKNY Cashmere Mist Eau de Parfum"),
    "Donna Karan Cashmere Mist",
  );
  assertEquals(await title("X Y Eau de Parfum Body Mist"), undefined);
  // The shop's "Intense" for a Le Parfum, but not where it is the name.
  assertEquals(
    await title("Jean Paul Gaultier Le Male Le Parfum Eau de Parfum Intense"),
    await title("Jean Paul Gaultier Le Male Le Parfum Eau de Parfum"),
  );
  assertEquals(
    await title("Yves Saint Laurent Libre Eau de Parfum Intense"),
    "Yves Saint Laurent Libre Intense",
  );
});

Deno.test("ParfumGroup: for whom, unless its tags contradict the name", async () => {
  const forWhom = async (title: string, ...tags: string[]) =>
    (await named(`${title} Eau de Parfum`, tags))?.[2];
  assertEquals(await forWhom("X Y", "Herrendüfte"), "m");
  assertEquals(await forWhom("X Y", "Damendüfte"), "w");
  assertEquals(await forWhom("X Y", "Damendüfte", "Herrendüfte"), "");
  assertEquals(await forWhom("X Y", "Damendüfte", "Unisexdüfte"), "");
  assertEquals(await forWhom("X Pour Femme", "Herrendüfte"), "");
  assertEquals(await forWhom("X For Men", "Damendüfte"), "");
});

Deno.test("ParfumGroup: only a refill or a set in stock", async () => {
  const type = async (size: string) =>
    (await named("X Y Eau de Parfum", [], size))?.[3];
  assertEquals(await type("100 ml / Nachfüllpackung"), "refill");
  assertEquals(await type("Set 50 ml + 10 ml"), "gift_set");
  assertEquals(await type("2 ml"), undefined);
});

Deno.test("ParfumGroup: the brand fits the name", () => {
  const brand = (name: string, house: string) => {
    const html = versions.replaceAll(
      "Dolce & Gabbana Anthology L`Imperatrice Eau de Toilette",
      name,
    ).replace('"Dolce & Gabbana"', `"${house}"`);
    return parfumgroup.parsePage(html, versionsUrl).brand;
  };
  assertEquals(brand("Donna Karan DKNY 24/7 EDP", "Donna Karan"), "DKNY");
  assertEquals(brand("Donna Karan Gold EDP", "Donna Karan"), "Donna Karan");
  assertEquals(
    brand("Xerjoff Casamorati 1888 Lira EDP", "Xerjoff"),
    "Casamorati",
  );
  const kilian = brand("By Kilian Angels` Share EDP", "By Kilian");
  assertEquals(
    brandAndName("Kilian Angels Share", kilian),
    { brand: "Kilian", name: "Angels Share" },
  );
});

Deno.test("ParfumGroup: the scent family its list tells", async () => {
  const told = async (body_html: string | null) => {
    const variants = [{ title: "50 ml", available: true }];
    const product = { handle: "x", title: "Fame Eau de Parfum", variants };
    const { products } = await read(
      JSON.stringify({ products: [{ ...product, body_html }] }),
    );
    return products[0].family;
  };
  assertEquals(
    await told("<li>\n<strong>Duftrichtung:</strong> Blumig-holzig</li>"),
    "Petal Garden",
  );
  assertEquals(await told("<p>Duftfamilie: Holzig</p>"), "Wood & Root");
  assertEquals(await told("<p>Ein blumiger Duft</p>"), undefined);
  assertEquals(await told(null), undefined);
});
