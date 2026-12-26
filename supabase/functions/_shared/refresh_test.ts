import { assert, assertEquals, assertRejects } from "@std/assert";
import { NotAllowed, PageGone, type Source, SourcePaused } from "./fetcher.ts";
import {
  type Deps,
  type Listed,
  refreshCatalogue,
  refreshFollowed,
  refreshPerfume,
  type ShopStatus,
  type Store,
} from "./refresh.ts";
import { fixture } from "./shops/fixtures/read.ts";
import { PageNotUnderstood, type ParsedOffer } from "./shops/adapter.ts";
import type { ShopId } from "./types.ts";

const primorUrl =
  "https://pt.primor.eu/pt_pt/carolina-herrera-coffret-good-girl-blush-eau-de-parfum-152472.html";
const pcUrl =
  "https://www.perfumesecompanhia.pt/pt/carolina-herrera-good-girl-blush-eau-de-parfum/20536M.html";
const primorPage = await fixture("primor_set.html");
const pcPage = (await fixture("pc_bottle.html")).replace(
  '"Givenchy"',
  '"Carolina Herrera"',
);
const pcSize = await fixture("pc_size.json");

class MemoryStore implements Store {
  products: { id: number; shop: ShopId; url: string; title: string }[] = [
    {
      id: 1,
      shop: "primor",
      url: primorUrl,
      title: "Carolina Herrera Good Girl Blush",
    },
    {
      id: 2,
      shop: "pc",
      url: pcUrl,
      title: "Carolina Herrera Good Girl Blush",
    },
  ];
  read = new Set<number>();
  saved = new Map<
    number,
    { offers: ParsedOffer[]; complete: boolean; brand: string; name: string }
  >();
  failures: [number, boolean][] = [];
  /** What claimProduct answers when the page is not for this caller. */
  otherwise: ShopStatus = "fresh";
  perfume = {
    id: 7,
    brand: "",
    name: "",
    concentration: "eau de parfum" as const,
    infoDue: true,
  };
  info: unknown[] = [];
  catalogue: Listed[][] = [];
  counts = { today: 1, lately: 1 };
  progress: (number | null)[] = [];
  due: number[] = [];
  saveListProgress = (_: ShopId, next: number | null) => (
    this.progress.push(next), Promise.resolve()
  );
  followedDue = () => Promise.resolve(this.due);
  productsOf = (id: number) => Promise.resolve(id === 7 ? this.products : null);
  claimProduct(id: number) {
    const mine = !this.read.has(id);
    this.read.add(id);
    return Promise.resolve(mine ? "read" as const : this.otherwise);
  }
  savePage(
    id: number,
    offers: ParsedOffer[],
    complete: boolean,
    brand: string,
    name: string,
  ) {
    this.saved.set(id, { offers, complete, brand, name });
    if (brand && !this.perfume.brand) {
      Object.assign(this.perfume, { brand, name });
    }
    return Promise.resolve(7);
  }
  families: [number, string][] = [];
  saveFamily = (id: number, family: string) => (
    this.families.push([id, family]), Promise.resolve()
  );
  markFailed = (id: number, unreadable: boolean) => (
    this.failures.push([id, unreadable]), Promise.resolve()
  );
  perfumeOf = () => Promise.resolve(this.perfume);
  saveInfo = (
    _: number,
    info: unknown,
  ) => (this.info.push(info), Promise.resolve());
  listCounts = () => Promise.resolve(this.counts);
  saveCatalogue = (_: ShopId, listed: Listed[]) => (
    this.catalogue.push(listed), Promise.resolve(listed.length)
  );
}

async function refreshed(id: number, deps: Deps) {
  const result = await refreshPerfume(id, deps);
  assert(result);
  return result;
}

type Pages = Record<string, string | Error>;
/** Answers by the end of the address; Scento knows nothing unless told. */
function setUp(pages: Pages) {
  const store = new MemoryStore();
  const asked: string[] = [];
  const get = (_: Source, url: string) => {
    asked.push(url);
    const key = Object.keys(pages).find((k) => url.endsWith(k));
    const answer = key
      ? pages[key]
      : JSON.stringify({ detail: { matches: [] } });
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve(answer);
  };
  return { store, asked, deps: { store, get, now: Date.now } };
}
const sizes = {
  "capacidade=35ml&pid=20536M&quantity=1": pcSize,
  "capacidade=50ml&pid=20536M&quantity=1": pcSize.replace("67085", "67086"),
};

Deno.test("opening a perfume reads both shops and every size", async () => {
  const t = setUp({
    "-152472.html": primorPage,
    "/20536M.html": pcPage,
    ...sizes,
  });
  assertEquals(await refreshPerfume(7, t.deps), {
    perfume: 7,
    shops: [{ shop: "primor", status: "updated" }, {
      shop: "pc",
      status: "updated",
    }],
  });
  assertEquals(t.store.saved.get(1)?.offers.length, 3);
  assertEquals(t.store.saved.get(2)?.offers.map((o) => o.sku), [
    "67088",
    "67085",
    "67086",
  ]);
  assertEquals(t.store.saved.get(2)?.complete, true);
  assertEquals([t.store.perfume.brand, t.store.perfume.name], [
    "Carolina Herrera",
    "Good Girl Blush",
  ]);
  assertEquals(t.store.info, [null], "asked Scento once, and it knows nothing");
});

Deno.test("a page read a moment ago is not read again", async () => {
  const t = setUp({});
  t.store.read = new Set([1, 2]);
  t.store.perfume.infoDue = false;
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops.map((s) => s.status), ["fresh", "fresh"]);
  assertEquals(t.asked, []);
});

Deno.test("one shop refusing leaves the other's prices", async () => {
  const t = setUp({
    "-152472.html": new SourcePaused("no"),
    "/20536M.html": pcPage,
    ...sizes,
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops.map((s) => s.status), ["paused", "updated"]);
  assertEquals([t.store.saved.has(1), t.store.failures], [false, []]);
});

Deno.test("a page that makes no sense is marked, not saved", async () => {
  const t = setUp({
    "-152472.html": "<html></html>",
    "/20536M.html": new Error("HTTP 500"),
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops.map((s) => s.status), ["failed", "failed"]);
  assertEquals([t.store.saved.size, t.store.failures], [0, [[1, true], [
    2,
    false,
  ]]]);
});

Deno.test("a size we could not read: the others are saved, as a part", async () => {
  const t = setUp({
    "/20536M.html": pcPage,
    "35ml&pid=20536M&quantity=1": pcSize,
    "50ml&pid=20536M&quantity=1": new Error("slow"),
    "-152472.html": primorPage,
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops[1].status, "failed");
  assertEquals(t.store.saved.get(2)?.offers.length, 2);
  assertEquals(t.store.saved.get(2)?.complete, false);
});

Deno.test("a page that is gone: nothing of it is sold any more", async () => {
  const t = setUp({
    "-152472.html": new PageGone("x"),
    "/20536M.html": pcPage,
    ...sizes,
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops[0].status, "updated");
  assertEquals(t.store.saved.get(1), {
    offers: [],
    complete: true,
    brand: "",
    name: "",
  });
});

Deno.test("stops starting new pages when the time is up", async () => {
  const t = setUp({ "-152472.html": primorPage });
  let clock = 0;
  const { shops } = await refreshed(7, {
    ...t.deps,
    now: () => (clock += 200_000),
  });
  assertEquals(shops.map((s) => s.status), ["failed", "failed"]);
  assertEquals(t.asked, []);
});

Deno.test("Scento failing changes nothing for the prices, and is asked again next time", async () => {
  const t = setUp({
    "-152472.html": primorPage,
    "/20536M.html": pcPage,
    ...sizes,
    "kind=perfume": new SourcePaused("no"),
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops.map((s) => s.status), ["updated", "updated"]);
  assertEquals(t.store.info, []);
});

Deno.test("an unknown perfume", async () => {
  assertEquals(await refreshPerfume(8, setUp({}).deps), null);
});

const xml = (...urls: string[]) =>
  `<urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
const scissors = "https://pt.primor.eu/pt_pt/lola-tesoura-2.html";

Deno.test("the shop's list: the perfumes only", async () => {
  const t = setUp({ "product_product.xml": xml(primorUrl, scissors) });
  assertEquals(await refreshCatalogue("primor", 0, t.deps), {
    listed: 1,
    added: 1,
    next: null,
  });
  assertEquals(t.store.catalogue, [[{
    url: primorUrl,
    title: "Carolina Herrera Good Girl Blush",
    match_key: "blush carolina girl good herrera",
    concentration: "eau de parfum",
    gender: "",
    offer_type: "gift_set",
  }]]);
});

Deno.test("a list that names its products itself", async () => {
  const t = setUp({
    "products.json?limit=250&page=1": await fixture("che_list.json"),
    "products.json?limit=250&page=2": '{"products":[]}',
  });
  assertEquals(await refreshCatalogue("cheprofumo", 0, t.deps), {
    listed: 3,
    added: 3,
    next: null,
  });
  assertEquals(t.store.catalogue[0][0], {
    url:
      "https://www.cheprofumo.com/products/212-vip-tester-eau-de-parfum-donna-80-ml",
    title: "Carolina Herrera 212 Vip",
    match_key: "212 carolina herrera vip",
    concentration: "eau de parfum",
    gender: "w",
    offer_type: "tester",
  });
});

Deno.test("what a list asks for first is asked for once in a run", async () => {
  const house = (name: string) =>
    `/pt/perfume_tipo-de-perfume/${name}/fm/</loc>`;
  const page = await fixture("perfumesclub_list.html");
  const t = setUp({
    "sitemap-FM.xml": `<urlset>${house("armani")}${house("dior")}</urlset>`,
    "/pt/perfume/armani/fm/": page,
    "/pt/perfume/dior/fm/": page,
  });
  const { next } = await refreshCatalogue("perfumesclub", 0, t.deps);
  assertEquals(next, null);
  assertEquals(t.asked.length, 3);
});

Deno.test("a list stops before the worker does, after a part at least", async () => {
  const page = await fixture("che_list.json");
  const t = setUp({
    "products.json?limit=250&page=1": page,
    "products.json?limit=250&page=2": page,
  });
  // Another shop's list began on this worker 80 seconds before.
  const deps = { ...t.deps, now: () => 80_000, stoppedAt: 150_000 };
  const { next } = await refreshCatalogue("cheprofumo", 0, {
    ...deps,
    now: () => t.asked.length ? 111_000 : 80_000,
  });
  assertEquals(next, 1);
  assertEquals(t.store.progress, [1]);
});

Deno.test("a list that is no list is not asked for again and again", async () => {
  for (const body of ["<html></html>", '{"errors":"no"}']) {
    const t = setUp({ "products.json?limit=250&page=1": body });
    await assertRejects(
      () => refreshCatalogue("cheprofumo", 0, t.deps),
      PageNotUnderstood,
    );
    assertEquals(t.store.progress, [null]);
  }
  // Its address is gone, or leads where robots.txt says no.
  for (const error of [new PageGone("/pt/x"), new NotAllowed("/pt/x?prefn1")]) {
    const t = setUp({ "products.json?limit=250&page=1": error });
    await assertRejects(() => refreshCatalogue("cheprofumo", 0, t.deps));
    assertEquals(t.store.progress, [null]);
  }
  // Refused for a day: it goes on from here after it.
  const t = setUp({
    "products.json?limit=250&page=1": new SourcePaused("HTTP 429"),
  });
  await assertRejects(() => refreshCatalogue("cheprofumo", 0, t.deps));
  assertEquals(t.store.progress, []);
});

Deno.test("a long list is read in parts, each going on from the last", async () => {
  const page = await fixture("pc_list.html");
  const t = setUp({
    "start=120&sz=120": page,
    "start=240&sz=120": page,
    "start=360&sz=120": "<div></div>",
  });
  let clock = 0;
  const now = () => (clock += 60_000);
  const part = await refreshCatalogue("pc", 120, { ...t.deps, now });
  assertEquals([part.listed, part.next], [6, 360]);
  assertEquals(t.store.progress, [240, 360]);
  assertEquals((await refreshCatalogue("pc", 360, t.deps)).next, null);
  assertEquals(t.asked.length, 3);
  assertEquals(t.store.progress, [240, 360, null]);
});

Deno.test("a list with nothing, or half of what it had, is reported once", async () => {
  const none = setUp({ "product_product.xml": xml(scissors) });
  none.store.counts = { today: 0, lately: 0 };
  await assertRejects(
    () => refreshCatalogue("primor", 0, none.deps),
    Error,
    "0 of 0",
  );
  // It was read: asking again five minutes later would read the same.
  assertEquals(none.store.progress, [null]);
  const half = setUp({ "product_product.xml": xml(primorUrl) });
  half.store.counts = { today: 1, lately: 3 };
  await assertRejects(
    () => refreshCatalogue("primor", 0, half.deps),
    Error,
    "1 of 3",
  );
  assertEquals(half.store.progress, [null]);
});

Deno.test("what happened to the last reading is told to who comes next", async () => {
  const t = setUp({});
  t.store.read = new Set([1, 2]);
  for (const status of ["paused", "failed", "reading"] as const) {
    t.store.otherwise = status;
    const { shops } = await refreshed(7, t.deps);
    assertEquals(shops.map((s) => s.status), [status, status]);
  }
  assertEquals(t.asked.filter((url) => !url.includes("scento")), []);
});

Deno.test("a size that is gone takes nothing else with it", async () => {
  const t = setUp({
    "/20536M.html": pcPage,
    "35ml&pid=20536M&quantity=1": new PageGone("x"),
    "50ml&pid=20536M&quantity=1": pcSize,
    "-152472.html": primorPage,
  });
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops[1].status, "updated");
  const saved = t.store.saved.get(2);
  assertEquals([saved?.offers.length, saved?.complete], [2, true]);
});

Deno.test("a page of sizes only, and none could be read", async () => {
  const none = await fixture("pc_no_size.html");
  const gone = Object.fromEntries(
    [30, 50, 90, 150].map((
      ml,
    ) => [`${ml}ml&pid=23678M&quantity=1`, new PageGone("x")]),
  );
  const t = setUp({ "/23678M.html": none, ...gone });
  t.store.products = [{
    ...t.store.products[1],
    url: pcUrl.replace("20536M", "23678M"),
  }];
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops[0].status, "failed");
  assertEquals([t.store.saved.size, t.store.failures], [0, [[2, true]]]);
});

Deno.test("one reference twice on a page is one offer", async () => {
  const t = setUp({
    "/20536M.html": pcPage,
    "35ml&pid=20536M&quantity=1": pcSize,
    "50ml&pid=20536M&quantity=1": pcSize,
    "-152472.html": primorPage,
  });
  await refreshed(7, t.deps);
  assertEquals(t.store.saved.get(2)?.offers.map((o) => o.sku), [
    "67088",
    "67085",
  ]);
});

Deno.test("followed perfumes one after the other, until the time is up", async () => {
  const t = setUp({
    "-152472.html": primorPage,
    "/20536M.html": pcPage,
    ...sizes,
  });
  // 8 was merged into another since the list was made.
  t.store.due = [8, 7, 7, 7];
  let clock = 0;
  const asked: number[] = [];
  const productsOf = t.store.productsOf;
  t.store.productsOf = (id) => {
    asked.push(id);
    clock += 40_000;
    return productsOf(id);
  };
  assertEquals(await refreshFollowed({ ...t.deps, now: () => clock }), {
    refreshed: 2,
    left: 1,
  });
  assertEquals(asked, [8, 7, 7]);
});

Deno.test("one followed perfume that fails does not stop the next", async () => {
  const t = setUp({
    "-152472.html": primorPage,
    "/20536M.html": pcPage,
    ...sizes,
  });
  t.store.due = [9, 7];
  const productsOf = t.store.productsOf;
  t.store.productsOf = (id) =>
    id === 9 ? Promise.reject(new Error("database")) : productsOf(id);
  assertEquals(await refreshFollowed(t.deps), { refreshed: 1, left: 0 });
  assertEquals(t.store.saved.size, 2);
});

Deno.test("no page is begun for a followed perfume after the run's own time", async () => {
  const t = setUp({
    "-152472.html": primorPage,
    "/20536M.html": pcPage,
    ...sizes,
  });
  let clock = 0;
  const { shops } = (await refreshPerfume(
    7,
    { ...t.deps, now: () => (clock += 1000) },
    500,
  ))!;
  assertEquals(shops.map((s) => s.status), ["failed", "failed"]);
  assertEquals(t.store.saved.size, 0);
});

Deno.test("the scent family of a list goes with its product", async () => {
  const t = setUp({
    "products.json?limit=250&page=1": await fixture("acque_list.json"),
    "products.json?limit=250&page=2": '{"products":[]}',
  });
  await refreshCatalogue("acque", 0, t.deps);
  assertEquals(
    t.store.catalogue[0].filter((p) => p.family).map((p) => [
      p.title,
      p.family,
    ]),
    [["Mugler Angel", "Amber & Resin"]],
  );
});

Deno.test("the scent family of a page is saved with its product", async () => {
  const tab = 'data-index="2" data-tabset-id="9">';
  const t = setUp({
    ...sizes,
    "/20536M.html": `${pcPage}<span ${tab} Família Olfativa </span>` +
      `<div ${tab} Floral Feminino<br/>Manga </div>`,
  });
  await refreshed(7, t.deps);
  assertEquals(t.store.families, [[2, "Petal Garden"]]);

  // The prices were saved: a family that was not says nothing about them.
  t.store.read.clear();
  t.store.saveFamily = () => Promise.reject(new Error("database"));
  const { shops } = await refreshed(7, t.deps);
  assertEquals(shops[1], { shop: "pc", status: "updated" });
  assertEquals(t.store.failures.filter(([id]) => id === 2), []);
});
