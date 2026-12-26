import { assertEquals, assertThrows } from "@std/assert";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { perfumesCompanhia } from "./perfumes_companhia.ts";

const url =
  "https://www.perfumesecompanhia.pt/pt/givenchy-linterdit-eau-de-parfum/20536M.html";
const bottle = await fixture("pc_bottle.html");
const set = await fixture("pc_set.html");
const size = await fixture("pc_size.json");
const sizeUrl = (ml: number) =>
  "https://www.perfumesecompanhia.pt/on/demandware.store/Sites-PC-Site/pt_PT/Product-Variation" +
  `?dwvar_20536M_capacidade=${ml}ml&pid=20536M&quantity=1`;

Deno.test("Perfumes & Companhia: the size shown, and where the others are", () => {
  const page = perfumesCompanhia.parsePage(bottle, url);
  assertEquals(page.brand, "Givenchy");
  assertEquals(page.offers, [{
    sku: "67088",
    gtin: "3274872372153",
    sizeMl: 80,
    offerType: "bottle",
    priceCents: 7845,
    inStock: true,
    contents: null,
  }]);
  assertEquals(page.moreUrls, [sizeUrl(35), sizeUrl(50)]);
});

Deno.test("Perfumes & Companhia: another size", () => {
  const page = perfumesCompanhia.parsePage(size, sizeUrl(35));
  assertEquals(page.offers, [{
    sku: "67085",
    gtin: null,
    sizeMl: 35,
    offerType: "bottle",
    priceCents: 5735,
    inStock: true,
    contents: null,
  }]);
  assertEquals(page.moreUrls, []);
});

Deno.test("Perfumes & Companhia: a gift set", () => {
  const [offer] = perfumesCompanhia.parsePage(
    set,
    "https://www.perfumesecompanhia.pt/pt/x-coffret-eau-de-toilette/61906M.html",
  ).offers;
  assertEquals(offer, {
    sku: "418971",
    gtin: "4011700911172",
    sizeMl: 50,
    offerType: "gift_set",
    priceCents: 4815,
    inStock: true,
    contents: "EDT 50 ml + Shower gel 200 ml",
  });
});

Deno.test("Perfumes & Companhia: a refill among the sizes of a bottle", () => {
  const other = size.replace(
    '"productFormat": "Não recarregável"',
    '"productFormat": "Recarga"',
  );
  assertEquals(
    perfumesCompanhia.parsePage(other, sizeUrl(35)).offers[0].offerType,
    "refill",
  );
  const page = bottle.replace(
    "pc-product-size-wrapper size-normal",
    "pc-product-size-wrapper recarga",
  );
  assertEquals(
    perfumesCompanhia.parsePage(page, url).offers[0].offerType,
    "refill",
  );
});

Deno.test("Perfumes & Companhia: a page we cannot trust is refused", () => {
  const bad = [
    "",
    "{}",
    "{ broken",
    "<html></html>",
    bottle.replaceAll("78.45", "0"),
    bottle.replaceAll('"EUR"', '"USD"'),
    size.replaceAll("57.35", "-1"),
  ];
  for (const body of bad) {
    assertThrows(
      () => perfumesCompanhia.parsePage(body, url),
      PageNotUnderstood,
    );
  }
});

const list = await fixture("pc_list.html");
const grid = (start: number) =>
  "https://www.perfumesecompanhia.pt/on/demandware.store/Sites-PC-Site/pt_PT/Search-UpdateGrid" +
  `?cgid=perfumes&start=${start}&sz=120`;

Deno.test("Perfumes & Companhia: the list, by each product's permanent number", async () => {
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(list));
  const page = await perfumesCompanhia.readList(get, 240);
  assertEquals(asked, [grid(240)]);
  // The address shown (414265) is that of the size on show, and may change.
  assertEquals(
    page.products[0].url,
    "https://www.perfumesecompanhia.pt/pt/chanel-chance-eau-fraiche-eau-de-parfum/45300M.html",
  );
  assertEquals(page.products.length, 3);
  assertEquals(page.next, 360);
});

Deno.test("Perfumes & Companhia: the list ends with a page without products", async () => {
  assertEquals(
    await perfumesCompanhia.readList(
      () => Promise.resolve("<div></div>"),
      2520,
    ),
    {
      products: [],
      next: null,
    },
  );
});

Deno.test("Perfumes & Companhia: no size chosen, so every size is elsewhere", async () => {
  const at =
    "https://www.perfumesecompanhia.pt/pt/yves-saint-laurent-libre-eau-de-parfum/23678M.html";
  const html = await fixture("pc_no_size.html");
  const page = perfumesCompanhia.parsePage(html, at);
  assertEquals([page.brand, page.offers], ["Yves Saint Laurent", []]);
  assertEquals(
    page.moreUrls.map((u) =>
      new URL(u).searchParams.get("dwvar_23678M_capacidade")
    ),
    ["30ml", "50ml", "90ml", "150ml"],
  );
  const noButtons = html.replaceAll("<button", "<span");
  assertThrows(
    () => perfumesCompanhia.parsePage(noButtons, at),
    PageNotUnderstood,
  );
});

Deno.test("Perfumes & Companhia: another product's page is refused", () => {
  const other = url.replace("20536M", "7M");
  assertThrows(
    () => perfumesCompanhia.parsePage(bottle, other),
    PageNotUnderstood,
  );
});

Deno.test("Perfumes & Companhia: the scent family of its own tab", () => {
  // As on its pages on 2026-12-26; the tabs before it change.
  const tab = (index: number) =>
    `<span class="tabSelector" data-index="0" data-tabset-id="9"> Descrição </span>
    <span class="tabSelector" data-index="${index}" data-tabset-id="9"> Fam&iacute;lia Olfativa </span>
    <div class="tabContent" data-index="0" data-tabset-id="9"> Um perfume amadeirado </div>
    <div class="tabContent" data-index="2" data-tabset-id="9"> Floral Feminino<br/>Manga, Incenso </div>`;
  const family = (html: string) =>
    perfumesCompanhia.parsePage(html, url).family;
  assertEquals(family(bottle), undefined);
  assertEquals(family(bottle + tab(2)), "Petal Garden");
  assertEquals(family(bottle + tab(3)), undefined);
});
