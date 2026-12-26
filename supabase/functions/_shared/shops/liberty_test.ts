import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { brandAndName, parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageGone, SourcePaused } from "../fetcher.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { liberty } from "./liberty.ts";

const at = (handle: string) =>
  `https://libertynicheboutique.com/products/${handle}`;
const preOrderUrl = at("maison-francis-kurkdjian-grand-soir");
const unboxedUrl = at("nishane-wulong-cha-extrait-unboxed");
const preOrder = await fixture("liberty_pre_order.html");
const unboxed = await fixture("liberty_unboxed.html");
const list = await fixture("liberty_list.json");

/** Reads the list, a page answering for each address or an error. */
const listed = (pages: Record<string, string | Error>) => {
  const asked: string[] = [];
  const get = (url: string) => {
    asked.push(url);
    const page = pages[url];
    return page instanceof Error ? Promise.reject(page) : Promise.resolve(page);
  };
  return { asked, read: () => liberty.readList(get, 0) };
};
const listUrl = "https://libertynicheboutique.com/products.json?limit=4&page=1";

/** What the list would call a product with this title, house and category. */
const named = async (
  title: string,
  vendor: string,
  category: string,
  description = "",
) => {
  const url = at("x");
  const product = {
    title,
    vendor,
    handle: "x",
    variants: [{ available: true }],
  };
  const page = JSON.parse(preOrder.replace(/<[^>]+>/g, ""));
  const { products } = await listed({
    [listUrl]: JSON.stringify({ products: [product] }),
    [url]: `<script type="application/ld+json">${
      JSON.stringify({ ...page, name: title, category, description })
    }</script>`,
  }).read();
  const perfume = parseName(products[0]?.name ?? "");
  return perfume && [perfume.title, perfume.concentration, perfume.offerType];
};

Deno.test("Liberty: a perfume it orders only once it is bought", () => {
  assertEquals(liberty.parsePage(preOrder, preOrderUrl), {
    brand: "Maison Francis Kurkdjian",
    offers: [{
      sku: "59005527327060",
      gtin: "3700559614242",
      sizeMl: 70,
      offerType: "bottle",
      // Not the crossed-out one.
      priceCents: 19999,
      inStock: true,
      preOrder: true,
      contents: null,
    }],
    moreUrls: [],
  });
});

Deno.test("Liberty: an unboxed bottle is a tester, here sold out", () => {
  const [offer] = liberty.parsePage(unboxed, unboxedUrl).offers;
  assertEquals(
    [offer.offerType, offer.inStock, offer.preOrder, offer.sizeMl],
    ["tester", false, false, 100],
  );
  const inStock = unboxed.replace("OutOfStock", "InStock");
  const [now] = liberty.parsePage(inStock, unboxedUrl).offers;
  assertEquals([now.inStock, now.preOrder], [true, false]);
});

Deno.test("Liberty: a page it does not understand is refused", () => {
  for (
    const page of [
      "<html></html>",
      preOrder.replaceAll('"EUR"', '"GBP"'),
      preOrder.replace(/"price": "199.99"/, '"price": null'),
      // Another product's page.
      preOrder.replaceAll("grand-soir", "gentle-fluidity"),
      preOrder.replace('?variant=59005527327060"\n', '"\n'),
    ]
  ) {
    assertThrows(
      () => liberty.parsePage(page, preOrderUrl),
      PageNotUnderstood,
    );
  }
});

Deno.test("Liberty: only a product's page says its concentration", async () => {
  const { asked, read } = listed({
    [listUrl]: list,
    [preOrderUrl]: preOrder,
    // "Perfumes & Colognes": it does not say which.
    [at("xerjoff-naxos")]: preOrder.replace("Eaux de Parfum", "Perfumes"),
  });
  assertEquals(await read(), {
    products: [{
      url: preOrderUrl,
      name: "Maison Francis Kurkdjian Grand Soir Eau de Parfum",
    }],
    next: 1,
  });
  // The one that is sold out is not asked for.
  assertEquals(asked, [listUrl, preOrderUrl, at("xerjoff-naxos")]);
});

Deno.test("Liberty: the names as the other shops write them", async () => {
  assertEquals(
    await named("Nishane Ani - Sealed", "Nishane", "Perfume Extracts"),
    ["Nishane Ani Extrait", "parfum", "bottle"],
  );
  assertEquals(
    await named(
      "Matière Première Vanilla Powder Extrait",
      "Matière Première",
      "Perfume Extracts",
    ),
    ["Matiere Premiere Vanilla Powder Extrait", "parfum", "bottle"],
  );
  assertEquals(
    await named(
      "Matière Première Cologne Cédrat - Unboxed",
      "Matière Première",
      "Eaux de Parfum",
    ),
    ["Matiere Premiere Cologne Cedrat", "eau de parfum", "tester"],
  );
  assertEquals(
    await named(
      "Initio Parfums Privés Side Effect",
      "Initio Parfums Privés",
      "Eaux de Parfum",
    ),
    ["Initio Side Effect", "eau de parfum", "bottle"],
  );
  // The title and the page do not agree.
  assertEquals(
    await named("BDK Gris Charnel Extrait", "BDK Parfums", "Eaux de Parfum"),
    null,
  );
  // Its category says one thing and its text another.
  assertEquals(
    await named(
      "Nishane Hacivat - Sealed",
      "Nishane",
      "Eaux de Parfum",
      "Hacivat Extrait de Parfum is a chypre.",
    ),
    null,
  );
  const initio = preOrder.replace(
    '"Maison Francis Kurkdjian"',
    '"Initio Parfums Privés"',
  );
  assertEquals(
    brandAndName(
      "Initio Side Effect",
      liberty.parsePage(initio, preOrderUrl).brand,
    ),
    { brand: "Initio", name: "Side Effect" },
  );
});

Deno.test("Liberty: one bad page does not end the reading, a refusal does", async () => {
  const pages = {
    [listUrl]: list,
    [preOrderUrl]: new PageGone("gone"),
    [at("xerjoff-naxos")]: "<html></html>",
  };
  assertEquals(await listed(pages).read(), { products: [], next: 1 });
  // A page that is slow or broken every time would hide all that come after it.
  assertEquals(
    await listed({ ...pages, [preOrderUrl]: new Error("HTTP 500") }).read(),
    { products: [], next: 1 },
  );
  await assertRejects(
    listed({ ...pages, [preOrderUrl]: new SourcePaused("403") }).read,
    SourcePaused,
  );
  assertEquals(await listed({ [listUrl]: '{"products": []}' }).read(), {
    products: [],
    next: null,
  });
  for (const body of ["<html>", "{}"]) {
    await assertRejects(listed({ [listUrl]: body }).read, PageNotUnderstood);
  }
});
