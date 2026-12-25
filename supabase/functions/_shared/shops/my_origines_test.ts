import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { listedName, myOrigines } from "./my_origines.ts";

const shop = "https://www.my-origines.com/pt";
const sizesUrl = `${shop}/terre-d-hermes-47118X01.html`;
const setUrl = `${shop}/la-petite-robe-noire-4371112Q.html`;
const sizes = await fixture("mo_sizes.html");
const set = await fixture("mo_set.html");
const list = await fixture("mo_list.html");

Deno.test("My Origines: every size on one page, each with its barcode", () => {
  const page = myOrigines.parsePage(sizes, sizesUrl);
  assertEquals(page.brand, "Hermès");
  assertEquals(page.moreUrls, []);
  assertEquals(
    page.offers.map((o) => [
      o.sku,
      o.gtin,
      o.sizeMl,
      o.offerType,
      o.priceCents,
      o.inStock,
    ]),
    [
      ["47118003", "3346130009702", 30, "bottle", 5397, false],
      ["47118035", "3346130009610", 50, "bottle", 5730, true],
      ["47118040", "3346130009603", 100, "bottle", 7365, true],
      ["47118047", "3346130013457", 200, "bottle", 11705, true],
      ["47118012", "3346130009672", 125, "refill", 8138, true],
    ],
  );
});

Deno.test("My Origines: a gift set, its bottle's size and what it holds", () => {
  assertEquals(myOrigines.parsePage(set, setUrl), {
    brand: "Guerlain",
    offers: [{
      sku: "4371112Q",
      gtin: "3346471001052",
      sizeMl: 50,
      offerType: "gift_set",
      priceCents: 6627,
      inStock: true,
      contents:
        "Eau de Toilette 50 ml + Miniatura de 5 ml + Leite Corporal de 75 ml",
    }],
    moreUrls: [],
  });
});

Deno.test("My Origines: barcodes only when it is sure whose they are", () => {
  const gtins = (html: string) =>
    myOrigines.parsePage(html, sizesUrl).offers.map((o) => o.gtin);
  // One size less than barcodes, and the size on show has another's.
  const [first] = sizes.match(/<label[\s\S]*?<\/label>/)!;
  assertEquals(gtins(sizes.replace(first, "")), [
    null,
    "3346130009603",
    null,
    null,
  ]);
  assertEquals(
    gtins(sizes.replace("ean&quot;:&quot;3346130009603", "ean&quot;:&quot;0")),
    [null, null, null, null, null],
  );
});

Deno.test("My Origines: a page we cannot trust is refused, never guessed", () => {
  const bad = [
    "",
    "<html><body>Manutenção</body></html>",
    sizes.replaceAll('"EUR"', '"USD"'),
    // Another product's page.
    sizes.replaceAll("terre-d-hermes-47118X01", "eau-47118X02"),
    // The two places that say the price disagree.
    sizes.replace('"price":73.65', '"price":63.65'),
    sizes.replaceAll(/ml(?=\s*<\/p>)/g, "g"),
  ];
  for (const html of bad) {
    assertThrows(
      () => myOrigines.parsePage(html, sizesUrl),
      PageNotUnderstood,
    );
  }
});

Deno.test("My Origines: the list gives brand, name and what it is", async () => {
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(list));
  const { products, next } = await myOrigines.readList(get, 2);
  assertEquals(asked, [
    `${shop}/perfumes/perfume-feminino/eau-de-parfum?page=2`,
  ]);
  assertEquals(next, 3);
  assertEquals(
    products.map((p) => [p.url.slice(shop.length + 1), parseName(p.name!)]),
    [
      ["boss-bottled-absolu-11117X16.html", {
        title: "Hugo Boss Boss Bottled Absolu Intense",
        matchKey: "absolu boss bottled hugo intense",
        gender: "m",
        concentration: "parfum",
        offerType: "bottle",
      }],
      ["good-girl-0211152K.html", {
        title: "Carolina Herrera Good Girl",
        matchKey: "carolina girl good herrera",
        gender: "",
        concentration: "eau de parfum",
        offerType: "gift_set",
      }],
      ["la-vie-est-belle-l-elixir-very-cherry-53313X2D.html", {
        title: "Lancome la Vie Est Belle Very Cherry Intense",
        matchKey: "belle cherry est intense la lancome very vie",
        gender: "w",
        concentration: "eau de parfum",
        offerType: "bottle",
      }],
    ],
  );
});

Deno.test("My Origines: one list after the other, to the last page of the last", async () => {
  const at = async (start: number, html = list) => {
    let asked = "";
    const get = (url: string) => (asked = url, Promise.resolve(html));
    const { next } = await myOrigines.readList(get, start);
    return [asked.slice(shop.length + 10), next];
  };
  const last = list.replace(/[?&]amp;page=(?:3|4|36)|page=(?:3|4|36)/g, "x");
  assertEquals(await at(0), ["perfume-feminino/eau-de-parfum", 2]);
  assertEquals(await at(2, last), [
    "perfume-feminino/eau-de-parfum?page=2",
    101,
  ]);
  assertEquals(await at(101), ["perfume-feminino/eau-de-toilette", 102]);
  assertEquals(await at(702, last), ["conjuntos-de-presente?page=2", null]);
});

Deno.test("My Origines: a list without products is no list", async () => {
  for (const html of ["", "<html></html>"]) {
    await assertRejects(
      () => myOrigines.readList(() => Promise.resolve(html), 0),
      PageNotUnderstood,
    );
  }
});

Deno.test("My Origines: for women or for men, from its own reference", async () => {
  const genders = async (from: string, to: string) => {
    const html = list.replaceAll(from, to);
    const { products } = await myOrigines.readList(
      () => Promise.resolve(html),
      0,
    );
    return products.map((p) => parseName(p.name!)?.gender);
  };
  assertEquals(await genders("11117X16", "11118X16"), ["m", "", "w"]);
  assertEquals(await genders("11117X16", "11113X16"), ["w", "", "w"]);
  assertEquals(await genders("11117X16", "11114X16"), ["w", "", "w"]);
  assertEquals(await genders("11117X16", "11123X16"), ["", "", "w"]);
  // What the text says goes first ("Intense Mulher").
  assertEquals(await genders("53313X2D", "53317X2D"), ["m", "", "w"]);
});

Deno.test("My Origines: only what the shop files under perfumes", async () => {
  const html = list.replaceAll("PARFUMS&quot;", "MAQUILLAGE&quot;");
  await assertRejects(
    () => myOrigines.readList(() => Promise.resolve(html), 0),
    PageNotUnderstood,
  );
});

Deno.test("My Origines: a refill on a page of its own", () => {
  const html = set.replaceAll(
    /Conjunto Eau de Toilette 50 ml[^<]*/g,
    "Recarga Eau de Parfum 150 ml ",
  );
  const [offer] = myOrigines.parsePage(html, setUrl).offers;
  assertEquals([offer.offerType, offer.sizeMl, offer.contents], [
    "refill",
    150,
    null,
  ]);
});

Deno.test("My Origines: names", () => {
  const named = (brand: string, name: string, line: string) => {
    const listed = listedName(brand, name, line);
    const p = listed ? parseName(listed) : null;
    return p && [p.title, p.concentration, p.gender, p.offerType];
  };
  assertEquals(
    named("Yves St Laurent", "Libre", "Eau de Parfum Recarregável Feminino"),
    ["Yves Saint Laurent Libre", "eau de parfum", "w", "bottle"],
  );
  assertEquals(
    named("Yves St Laurent", "La Nuit de l'Homme", "Le Parfum"),
    ["Yves Saint Laurent la Nuit de Lhomme", "parfum", "", "bottle"],
  );
  assertEquals(
    named(
      "Leonard",
      "Eau Fraîche",
      "Conjunto de presente Eau de toilette 100 ml + Gel de banho 200 ml",
    ),
    ["Leonard Eau Fraiche", "eau de toilette", "", "gift_set"],
  );
  const key = (name: string, line: string) => {
    const listed = listedName("X", name, line);
    return listed && parseName(listed)?.matchKey;
  };
  // Another perfume than "Narciso": the name goes on around the concentration.
  assertEquals(
    [
      key("Narciso", "Eau de parfum poudrée"),
      key("Narciso", "Eau de Parfum Cristal 50 ml"),
      key("Aqua Allegoria Forte", "Rosa Rossa Eau de Parfum"),
      key("Aqua Allegoria Forte", "Eau de Parfum Nerolia Vetiver"),
      key("Bright Crystal", "Eau de Toilette Absolu"),
      key("Olympéa Elixir", "Eau de Parfum Intenso"),
      key("Sì Passione", "Eau de parfum intensa floral ambarina"),
      key("Irrésistible", "Eau de parfum Very Floral"),
      // "Boisée" and "Ambrée" elsewhere.
      key("Gentleman", "Eau de parfum Amadeirada"),
      key("Gentleman", "Eau de parfum Boisée"),
      key("Gentleman Society", "Eau de parfum ambarina"),
    ],
    [
      "narciso poudree x",
      "cristal narciso x",
      "allegoria aqua forte rosa rossa x",
      "allegoria aqua forte nerolia vetiver x",
      "absolu bright crystal x",
      "elixir intense olympea x",
      "intense passione si x",
      "floral irresistible very x",
      "boisee gentleman x",
      "boisee gentleman x",
      "ambree gentleman society x",
    ],
  );
  // Sets: of the first bottle, whatever small ones come with it.
  assertEquals(
    [
      key(
        "Patchouli",
        "Conjunto Eau de Parfum Intense 100 ml + Mini-atomizador 11 ml",
      ),
      key("Angel", "Conjunto Eau de Parfum 50 ml + 2 x 10 ml"),
      key("Angel", "Conjunto Eau de Parfum 50 ml + 2 Miniaturas"),
      key(
        "Angel",
        "Conjunto de presente Eau de Parfum Edição Limitada Dia da Mãe 50 ml + 2 Produtos",
      ),
      key("Angel", "Conjunto de oferta Eau de Parfum 90ml + 3 produtos"),
    ],
    ["intense patchouli x", "angel x", "angel x", "angel x", "angel x"],
  );
  // What it smells of, for whom, in what bottle: not the name.
  for (
    const line of [
      "Eau de Parfum",
      "Eau de Parfum 100 ml",
      "Eau de Parfum Recarregável Para Mulher Floral, Frutado e Almiscarado",
      "Eau de Parfum floral frutado para mulher",
      "Eau de Parfum - Notas florais, frescas e especiadas",
      "Eau de Parfum Florais",
      "Eau de Parfum Édition Limitée 100 ml",
      "Eau de Parfum Collector Recarregável 80 ml",
      "Eau de Parfum Homme Boisée Ambrée Recarregável",
      "Eau de Parfum Ambrée Boisée pour Homme Notes de Poivre Rose, Vanille",
      "Eau de Parfum Roll-On 15ml",
      "Eau de Parfum Frasco",
      "L' Eau de Parfum",
    ]
  ) assertEquals(key("Alien", line), "alien x", line);
  for (
    const line of [
      "Gel de banho 200 ml",
      "Eau Parfumée 100 ml",
      "Bougie Parfumée Classique 270 g",
      "Conjunto de miniaturas Eau de Parfum 5 x 8 ml",
      "Mini Conjunto de Descoberta Eau de Parfum 5 x 1,5 ml",
    ]
  ) assertEquals(key("Angel", line), null, line);
});
