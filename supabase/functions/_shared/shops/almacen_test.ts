import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { brandAndName, parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { almacen, readTitle } from "./almacen.ts";

const at = (path: string) => `https://www.almacendeperfumesoutlet.com/${path}`;
const testerUrl = at(
  "mujer/gucci-bloom-ambrosia-d-oro-edp-100-ml-sin-caja.html",
);
const tester = await fixture("almacen_tester.html");
const noDiscount = await fixture("almacen_no_discount.html");
const list = await fixture("almacen_list.html");

/** What the title makes of the perfume and what is sold of it. */
const read = (title: string) => {
  const sold = readTitle(title);
  const perfume = sold && parseName(sold.name);
  return perfume && [
    perfume.title,
    perfume.concentration,
    perfume.gender,
    sold.sizeMl,
    sold.offerType,
  ];
};
const nameOf = (title: string) => read(title)?.slice(0, 2);

Deno.test("Almacén: the asterisk is a tester", () => {
  assertEquals(almacen.parsePage(tester, testerUrl), {
    brand: "Gucci",
    offers: [{
      sku: "61114",
      gtin: null,
      sizeMl: 100,
      offerType: "tester",
      priceCents: 8142,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
  });
});

Deno.test("Almacén: without a discount the page says the price in another way", () => {
  const url = at("hombre/guy-laroche-drakar-noir-edt-100-ml.html");
  const { brand, offers: [offer] } = almacen.parsePage(noDiscount, url);
  assertEquals(
    [brand, offer.sku, offer.priceCents, offer.inStock],
    ["Guy Laroche", "5865", 2000, true],
  );
});

Deno.test("Almacén: none left, nobody can buy it", () => {
  const none = tester.replace(/<option value="1">1<\/option>/, "");
  assertEquals(almacen.parsePage(none, testerUrl).offers[0].inStock, false);
});

Deno.test("Almacén: another page than asked for is not read", () => {
  const refused = (html: string, url = testerUrl) =>
    assertThrows(() => almacen.parsePage(html, url), PageNotUnderstood);
  refused(tester, at("mujer/another.html"));
  refused("<html></html>");
  refused(tester.replace(/<select[\s\S]*?<\/select>/, ""));
  refused(tester.replaceAll("81.42", ""));
  refused(tester.replace(/<h1([^>]*)>[^<]*</, "<h1$1>Gucci Deo 100 ml<"));
});

Deno.test("Almacén: its initials are houses", () => {
  assertEquals(read("P R Phantom parfum 100 ml *"), [
    "Rabanne Phantom",
    "parfum",
    "",
    100,
    "tester",
  ]);
  assertEquals(nameOf("H B Bottled edt 100 ml"), [
    "Hugo Boss Bottled",
    "eau de toilette",
  ]);
  assertEquals(
    nameOf("JPG Le Male edt 125 ml*")?.[0],
    "Jean Paul Gaultier le Male",
  );
  assertEquals(nameOf("C K be edt 200 ml *")?.[0], "Calvin Klein Ck Be");
  assertEquals(
    nameOf("C H Bad Boy men edt 100 ml *")?.[0],
    "Carolina Herrera Bad Boy",
  );
  assertEquals(nameOf("D&G The One edp 75 ml")?.[0], "Dolce Gabbana The One");
  assertEquals(nameOf("LA FEMME PRADA EDP.100ml*")?.[0], "Prada la Femme");
  // A house it does not know: whose perfume it is cannot be told.
  assertEquals(read("MATCH RACE UNISEX EDP 50 ml"), null);
});

Deno.test("Almacén: its names in the words of the other shops", () => {
  assertEquals(
    nameOf("Armani Aqua di gioia edp 50 ml * NUEVO FORMATO")?.[0],
    "Armani Acqua di Gioia",
  );
  assertEquals(
    nameOf("Dior Mis Dior edt 100 ml * nuevo formato")?.[0],
    "Dior Miss Dior",
  );
  assertEquals(
    nameOf("P R Lady milion royal edp 80 ml *")?.[0],
    "Rabanne Lady Million Royal",
  );
  assertEquals(nameOf("Lancome Idole l´eau de parfum 50 ml *"), [
    "Lancome Idole",
    "eau de parfum",
  ]);
  assertEquals(
    nameOf("P R Invictus victory elixir edp intense 100 ml *")?.[1],
    "parfum",
  );
  assertEquals(
    nameOf("Hermes Terre eau givree edp 100 ml * recargable")?.[0],
    "Hermes Terre Dhermes Eau Givree",
  );
  assertEquals(nameOf("H B men edt 125 ml")?.[0], "Hugo Boss Hugo Man");
  assertEquals(
    nameOf("H BOSS JOUR FEMME EDP.V. 75 ML *")?.[0],
    "Hugo Boss Jour pour Femme",
  );
});

Deno.test("Almacén: perfumes that share a name are told apart", () => {
  const whose = (title: string) => {
    const perfume = parseName(readTitle(title)?.name ?? "");
    return [perfume?.matchKey, perfume?.gender];
  };
  assertEquals(whose("Juicy  Couture edp 100 ml*"), ["couture juicy", ""]);
  assertEquals(
    whose("Juicy Couture Couture edp 100 ml")[0],
    "couture couturecouture juicy",
  );
  // Its women's section has them; the men's have the same name.
  assertEquals(whose("Jimmy Choo edt 100 ml *"), ["choo jimmy", "w"]);
  assertEquals(whose("D&G The One edp 75 ml"), ["dolce gabbana one the", "w"]);
  assertEquals(whose("D G Devotion edp 100 ml *"), [
    "devotion dolce gabbana",
    "w",
  ]);
  assertEquals(whose("D G Light blue edt 100 ml"), [
    "blue dolce gabbana light",
    "w",
  ]);
  assertEquals(whose("D&G Light blue men edt 125 ml *"), [
    "blue dolce gabbana homme light pour",
    "m",
  ]);
});

Deno.test("Almacén: misspelt, but said: the concentration and no box", () => {
  assertEquals(nameOf("Lancome Idole l´eau de tolilette 50 ml *"), [
    "Lancome Idole",
    "eau de toilette",
  ]);
  assertEquals(
    read("Bennetton united dreams stay positive edt 15 ml s/c")?.[4],
    "tester",
  );
});

Deno.test("Almacén: men and woman are not the name, unless they are", () => {
  assertEquals(read("Armani code men edt 75 ml *"), [
    "Armani Code",
    "eau de toilette",
    "m",
    75,
    "tester",
  ]);
  assertEquals(read("Prada Paradoxe woman edp 90 ml"), [
    "Prada Paradoxe",
    "eau de parfum",
    "w",
    90,
    "bottle",
  ]);
  assertEquals(read("P R Ultra Violet woman edp 80 ml")?.[2], "w");
  assertEquals(nameOf("Loewe 001 woman edt 100 ml *")?.[0], "Loewe 001 Woman");
  assertEquals(
    nameOf("Bvlgari Man in Black edp 100 ml*")?.[0],
    "Bvlgari Man In Black",
  );
  assertEquals(
    nameOf("C H men edt 100 ml * SIN CAJA")?.[0],
    "Carolina Herrera Men",
  );
});

Deno.test("Almacén: no box is a tester, no cap is said", () => {
  const sold = readTitle("Rochas Desir woman edt 75 ml * SIN TAPON");
  assertEquals([sold?.offerType, sold?.contents], ["tester", "no cap"]);
  assertEquals(
    read("Titto Bluni collezione black edt 100 ml SIN CAJA")?.[4],
    "tester",
  );
  assertEquals(
    read("Cacharel Lou Lou edp 50 ml CAJA SIN CELOFAN")?.[4],
    "bottle",
  );
  assertEquals(
    read("Burberry Goddess intense edp recarga 150 ml")?.[4],
    "refill",
  );
  assertEquals(read("Burberry Hero parfum 100 ml recargable")?.[4], "bottle");
});

Deno.test("Almacén: a set and what it holds", () => {
  const set = readTitle("Set Amor Amor edt 100 ml + edt 30 ml");
  assertEquals(
    [set?.brand, set?.sizeMl, set?.offerType, set?.contents],
    ["Cacharel", 100, "gift_set", "100 ml + edt 30 ml"],
  );
});

Deno.test("Almacén: what is not a new, full bottle is left out", () => {
  assertEquals(
    readTitle("Set N R woman edp 100 ml + mini pure musc edp 10 ml")?.offerType,
    "gift_set",
  );
  for (
    const title of [
      "Esthee Lauder Pleasures edp mini 15 ml",
      "Cacharel Anais edt 100 ml CAJA LIGERAMENTE DAÑADA",
      "Ralph Lauren Polo blue Men edt 125 ml * FORMATO ANTIGUO",
      "Tous Touch Elixir edp 50 ml 2 unidades LAS 2 UNIDADES SALEN A 53.10€",
      "CH GOOD GIRL EDP 1.5ML Vapo 12 unidades 18 ml",
      "YSL Opium Black edp 1,2 ml",
      "Issey Miyake pour homme bleue edt 3 x 20 ml recargas",
      "A D Agua de Bambu MEN EDT Vial 20 ml",
      "Armani Aqua di gio after shave lotion 100 ml",
      "Dior Addict Fraiche 100 ml *", // no concentration
      "Dior J`Adore Voile de Parfum 100 ml* SIN CAJA",
      "TRUSSARDI DELICATE ROSE EDT.100*", // no unit
    ]
  ) assertEquals(readTitle(title), null, title);
});

Deno.test("Almacén: the brand fits the title it is saved with", () => {
  for (
    const title of [
      "Hermès caleche edt 100 ML *",
      "D G Q edp 100 ml *",
      "Chloé Love Story edp 75 ml",
      "Lancome Tresor edp 30 ml",
    ]
  ) {
    const sold = readTitle(title)!;
    const perfume = parseName(sold.name)!;
    assertEquals(brandAndName(perfume.title, sold.brand).brand, sold.brand);
  }
});

Deno.test("Almacén: the list, page after page, one after the other", async () => {
  const asked: string[] = [];
  const from = async (start: number, html = list) => {
    const got = await almacen.readList((url) => {
      asked.push(url);
      return Promise.resolve(html);
    }, start);
    return got;
  };
  assertEquals(await from(0), {
    products: [{
      url: at("hombre/mugler-angel-a-men-edt-100-ml-recargable-caja-si.html"),
      name: "Mugler Angel A edt para homem",
    }, {
      url: at("hombre/bulgari-pour-homme-edp-100-ml.html"),
      name: "Bvlgari pour homme edp tester",
    }],
    next: 1,
  });
  // 262 products, 12 a page.
  assertEquals((await from(20)).next, 21);
  assertEquals((await from(21)).next, 1000);
  assertEquals((await from(2021)).next, null);
  assertEquals(asked, [
    at("hombre.html"),
    at("hombre.html?pagina=21"),
    at("hombre.html?pagina=22"),
    at("sets-regalo.html?pagina=22"),
  ]);
  await assertRejects(() => from(0, "<html></html>"), PageNotUnderstood);
});
