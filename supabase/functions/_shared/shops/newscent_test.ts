import { assertEquals, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { newscent, readTitle } from "./newscent.ts";

const at = "https://www.newscent.pt/products/";
const sizes = await fixture("newscent_sizes.html");
const one = await fixture("newscent_one.html");
const list = await fixture("newscent_list.json");

const named = (title: string, tags: string[] = []) => {
  const name = readTitle("", title, tags);
  const parsed = name && parseName(name);
  return parsed
    ? [parsed.title, parsed.concentration, parsed.gender, parsed.offerType]
    : null;
};

Deno.test("Newscent: every size with its price, stock and barcode", () => {
  const { brand, offers } = newscent.parsePage(sizes, `${at}dior-poison-et`);
  assertEquals(brand, "Dior");
  assertEquals(
    offers.map((o) => [o.sku, o.gtin, o.sizeMl, o.priceCents, o.inStock]),
    [
      ["39422126948548", "3348900011595", 30, 4875, false],
      ["39422126981316", "3348900011632", 50, 6640, false],
      ["39422127014084", "3348900011687", 100, 12995, true],
    ],
  );
});

Deno.test("Newscent: a product of one size has it in its name", () => {
  const { offers } = newscent.parsePage(
    one,
    `${at}pepe-jeans-life-is-now-jeans-tonic-for-him-et-100ml`,
  );
  assertEquals(offers, [{
    sku: "53697313964368",
    gtin: "8436611106954",
    sizeMl: 100,
    offerType: "bottle",
    priceCents: 3495,
    inStock: true,
    contents: null,
  }]);
});

Deno.test("Newscent: its short words, and for whom", () => {
  assertEquals(named("DIOR POISON ET", ["Senhoras"]), [
    "Dior Poison",
    "eau de toilette",
    "w",
    "bottle",
  ]);
  assertEquals(named("DAVIDOFF COOL WATER NIGHT DIVE H  ET", ["Homens"]), [
    "Davidoff Cool Water Night Dive",
    "eau de toilette",
    "m",
    "bottle",
  ]);
  assertEquals(named("Carolina Herrera 212 Sexy Ep .")?.slice(0, 2), [
    "Carolina Herrera 212 Sexy",
    "eau de parfum",
  ]);
  assertEquals(
    named("Givenchy Xeryus Rouge Man Eau de Toilette 100ml (Original)")?.[0],
    "Givenchy Xeryus Rouge",
  );
  assertEquals(
    named("CALVIN KLEIN ETERNITY FOR MEN ET")?.[0],
    "Calvin Klein Eternity For Men",
  );
  // "Chevignon H EDT" has a letter for him, not a name.
  assertEquals(
    readTitle("Chevignon", "CHEVIGNON H ET", ["Homens"]),
    "CHEVIGNON Eau de Toilette para homem",
  );
  assertEquals(named("JPG CLASSIQUE ET")?.[0], "Jean Paul Gaultier Classique");
});

Deno.test("Newscent: a perfume called Man keeps its name", () => {
  const name = readTitle("Bvlgari", "BVLGARI MAN ET", ["Homens"]);
  assertEquals(parseName(name!)?.title, "Bvlgari Man");
});

Deno.test("Newscent: a set, by its bottle", () => {
  assertEquals(
    named(
      "Paco Rabanne Paco Man Eau de Toilette 100ml + Desodorizante Spray 150ml Coffret",
    ),
    ["Rabanne Paco", "eau de toilette", "m", "gift_set"],
  );
});

Deno.test("Newscent: what is not a new, full bottle is left out", () => {
  for (
    const title of [
      "Calvin Klein Eternity Man Stick Desodorizante 75ml",
      "FACONNABLE FEMME EP caixa danificada",
      "Paco Rabanne XS ET embalagem antiga",
      "Lattafa Asad Collection Man Eau de Parfum 4 X 25ml (Original)",
      "Miss Sixty",
    ]
  ) assertEquals(named(title), null, title);
});

Deno.test("Newscent: the list, only what is in stock and has its size", async () => {
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(list));
  const { products, next } = await newscent.readList(get, 1);
  assertEquals([asked, next], [
    ["https://www.newscent.pt/products.json?limit=250&page=2"],
    2,
  ]);
  assertEquals(products[0].url, `${at}dior-poison-et`);
  const read = (body: string) =>
    newscent.readList(() => Promise.resolve(body), 4);
  assertEquals(await read('{"products":[]}'), { products: [], next: null });
  const [dior] = JSON.parse(list).products;
  const listed = async (change: Record<string, unknown>) =>
    (await read(JSON.stringify({ products: [{ ...dior, ...change }] })))
      .products.length;
  assertEquals(await listed({ variants: [{ title: "50ml" }] }), 0);
  assertEquals(
    await listed({ variants: [{ title: "Default Title", available: true }] }),
    0,
  );
});

Deno.test("Newscent: a page we cannot trust is refused", () => {
  const url = `${at}dior-poison-et`;
  for (
    const html of [
      "",
      sizes.replaceAll('"EUR"', '"USD"'),
      sizes.replaceAll("dior-poison-et", "dior-dune-et"),
      sizes.replace('"price": 48.75', '"price": 0'),
      sizes.replaceAll("DIOR POISON ET", "DIOR POISON DESODORIZANTE"),
    ]
  ) assertThrows(() => newscent.parsePage(html, url), PageNotUnderstood);
});

Deno.test("Newscent: the house as its name writes it, not in one word", () => {
  const house = (vendor: string, title: string) =>
    newscent.parsePage(
      sizes.replace('"Dior"', JSON.stringify(vendor))
        .replaceAll("DIOR POISON ET", title),
      `${at}dior-poison-et`,
    ).brand;
  assertEquals(house("HugoBoss", "Hugo Boss Deep Red Ep"), "Hugo Boss");
  assertEquals(
    house("EstéeLauder", "Estée Lauder Beautiful EP"),
    "Estée Lauder",
  );
  assertEquals(house("chanel", "Chanel Chance ET"), "Chanel");
  assertEquals(house("MontBlanc", "MONTBLANC LEGEND ET"), "Mont Blanc");
  assertEquals(
    house("PepeJeansLondon", "Pepe Jeans For Her  Ep"),
    "Pepe Jeans",
  );
  assertEquals(house("NinaRicci", "Nina Ricci, Ricci Ricci Ep"), "Nina Ricci");
  assertEquals(
    house("karl Lagerfeld", "Karl Lagerfeld Classic ET"),
    "Karl Lagerfeld",
  );
  // The label has the accent that the name leaves out.
  assertEquals(house("HERMÈS", "Hermes Terre D'Hermès ET"), "HERMÈS");
  assertEquals(
    house("Women Secret", "Women Secret Intimate Ep"),
    "Women's Secret",
  );
  // The shop's own name, or another house: the name does not fit either.
  assertEquals(house("NewScent", "CUBA OURO ET"), "NewScent");
});

Deno.test("Newscent: the word decides for whom, not a wrong label", () => {
  assertEquals(
    named("Jovan Black Musk Woman Eau de Cologne", ["Homens"])?.slice(0, 3),
    ["Jovan Black Musk", "eau de cologne", "w"],
  );
  assertEquals(named("Georges Rech Mon Amour EP", ["SENHORA"])?.[2], "w");
});

Deno.test("Newscent: Man before the concentration, and the name after it", () => {
  const title = (house: string, text: string) =>
    parseName(readTitle(house, text, [])!)?.title;
  assertEquals(
    title("Dolce & Gabbana", "Dolce & Gabbana Man EDT K By D&G (Original)"),
    "Dolce Gabbana K By Dg",
  );
  assertEquals(
    title("Bvlgari", "BVLGARI MAN ET 100ml (Original)"),
    "Bvlgari Man",
  );
  // The house twice is no name: the same perfume as "Mercedes-Benz Man".
  assertEquals(
    parseName(
      readTitle("MERCEDES-BENZ", "Mercedes Benz Man EDT Mercedes-Benz", [])!,
    )?.matchKey,
    "benz man mercedes",
  );
  // Its name in every shop.
  assertEquals(
    title("LATTAFA", "Armaf Club de Nuit Intense Man Eau de Toilette 105ml"),
    "Armaf Club de Nuit Intense Man",
  );
});

Deno.test("Newscent: houses as the other shops write them", () => {
  for (const women of ["Woman Secret", "WOMEN SECRET", "Women's Secret"]) {
    assertEquals(named(`${women} Intimate Ep`)?.[0], "Women S Secret Intimate");
  }
  assertEquals(named("Montblanc Legend Et")?.[0], "Mont Blanc Legend");
  assertEquals(named("Lattafa Maahir Unissex EP")?.[0], "Lattafa Maahir");
  assertEquals(
    named("Pepe Jeans So Bold For Him Eau de Parfum Rechargeable")?.[0],
    "Pepe Jeans So Bold For Him",
  );
});
