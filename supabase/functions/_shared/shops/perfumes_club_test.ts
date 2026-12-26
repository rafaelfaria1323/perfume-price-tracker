import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { NotAllowed, PageGone, SourcePaused } from "../fetcher.ts";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { fixture } from "./fixtures/read.ts";
import { perfumesClub } from "./perfumes_club.ts";

const shop = "https://www.perfumesclub.pt";
const list = await fixture("perfumesclub_list.html");
const refill = await fixture("perfumesclub_refill.html");
const refillUrl =
  `${shop}/pt/burberry/burberry-goddess-eau-de-parfum-vaporizador/p_93556/`;
const set = await fixture("perfumesclub_set.html");
const setUrl = `${shop}/pt/calvin-klein/ck-one-lote-51994/p_51994/`;

const sitemap = (...houses: string[]) =>
  houses.map((house) =>
    `<url><loc>${shop}/pt/perfume_tipo-de-perfume/${house}/fm/</loc></url>`
  ).join("\n");

/** A shop with these houses, whose pages are `page(address)`. */
function shopOf(houses: string[], page: (url: string) => string) {
  const asked: string[] = [];
  const get = (url: string) => {
    asked.push(url.replace(shop, ""));
    return Promise.resolve(
      url === `${shop}/sitemap-FM.xml` ? sitemap(...houses) : page(url),
    );
  };
  return { asked, get };
}

/** One product, as a house's page has it. */
const card = (
  { house = "Dior", name, kind, slug, family = "" }: {
    house?: string;
    name: string;
    kind: string;
    slug: string;
    family?: string;
  },
) =>
  `<div id="1" class="productList gamas" data-nombre="${name}" data-bn="${house}" data-d7="${family}" data-sexo="0">
  <a href="/pt/x/${slug}/p_1/" class="imageProductDouble"></a>
  <em>${name}</em> <span>${kind} unisex</span></div>`;

const listed = async (...cards: string[]) =>
  (await perfumesClub.readList(
    shopOf(["x"], () => `<body>${cards.join("")}`).get,
    0,
  )).products;

const named = async (...cards: string[]) =>
  (await listed(...cards)).map(({ name }) => {
    const { title, concentration } = parseName(name!)!;
    return `${title} | ${concentration}`;
  });

Deno.test("Perfume's Club: what a house's page lists", async () => {
  const { get } = shopOf(["dior"], () => list);
  const { products, next } = await perfumesClub.readList(get, 0);
  assertEquals(next, null);
  assertEquals(
    products.map(({ url, name, family }) => {
      const perfume = parseName(name!)!;
      return [
        url.split("/").slice(5).join("/"),
        perfume.title,
        perfume.concentration,
        perfume.gender,
        perfume.offerType,
        family,
      ].join(" | ");
    }),
    [
      // Its name is "Sauvage", filed under "Eau de Parfum".
      "sauvage-parfum-vaporizador/p_86392/ | Dior Sauvage | parfum | m | bottle | ",
      "sauvage-elixir-de-parfum-vaporizador/p_567572/ | Dior Sauvage | elixir | m | bottle | ",
      // Its refill has the same address.
      "burberry-goddess-eau-de-parfum-vaporizador/p_93556/ | Burberry Goddess | eau de parfum | w | bottle | ",
      "gentleman-eau-de-toilette-intense-vaporizador/p_222995/ | Givenchy Gentleman Intense | eau de toilette | m | bottle | ",
      "my-way-lote/p_56445/#eau-de-parfum | Armani My Way | eau de parfum | w | gift_set | ",
      "my-way-eau-de-parfum-vaporizador/p_076522/ | Armani My Way | eau de parfum | w | bottle | ",
      // Le Male's set could be either of its two: left out.
      "le-male-edt-vapo/p_31510/ | Jean Paul Gaultier le Male | eau de toilette | m | bottle | ",
      "le-male-eau-de-parfum-vaporizador/p_323158/ | Jean Paul Gaultier le Male | parfum | m | bottle | ",
      "this-is-her!-edp-vapo/p_91856/ | Zadig Voltaire This Is Her | eau de parfum | w | bottle | ",
      "sultan-vetiver-extrait-de-parfum-vaporizador/p_23972/ | Nishane Sultan Vetiver Extrait | parfum |  | bottle | ",
      "boss-bottled-parfum-eau-de-parfum-vaporizador/p_73081/ | Hugo Boss Bottled | parfum | m | bottle | ",
      "elise-eau-de-parfum-refill/p_891355/ | Maar Nayla | eau de parfum | w | refill | ",
      "n-5-eau-de-perfume-vaporizador/p_295/ | Chanel N5 | eau de parfum | w | bottle | Petal Garden",
    ],
  );
});

Deno.test("Perfume's Club: names a machine translated", async () => {
  const kind = "Eau de Parfum - Perfumes de nicho";
  for (
    const [name, house, slug, expected] of [
      [
        "Extrato de perfume DURO",
        "Nasomatto",
        "duro-extrait-de-parfum-vaporizador",
        "Nasomatto Extrait Duro | parfum",
      ],
      [
        "TRAJAN extract de parfum",
        "Electimuss",
        "trajan-extrato-de-perfume",
        "Electimuss Trajan Extrait | parfum",
      ],
      [
        "Lima Tonka água doce",
        "Adolfo Dominguez",
        "agua-fresca-lima-tonka",
        "Adolfo Dominguez Lima Tonka Agua Fresca | eau de parfum",
      ],
      [
        "Bem-estar da água perfumada SHISO",
        "Roger & Gallet",
        "shiso",
        "Roger Gallet Eau Parfumee Shiso | eau de parfum",
      ],
      [
        "VIKING COLOGNE",
        "Creed",
        "viking-cologne-eau-de-parfum-vaporizador",
        "Creed Viking Cologne | eau de parfum",
      ],
      [
        "L’EAU DE TOILETTE",
        "Tous",
        "tous-leau",
        "Tous Leau de Toilette | eau de parfum",
      ],
    ]
  ) assertEquals(await named(card({ name, house, slug, kind })), [expected]);
});

Deno.test("Perfume's Club: a parfum, or a name that says parfum", async () => {
  for (
    const [name, house, slug, kind, expected] of [
      // Parfums filed under "Eau de Parfum".
      [
        "SCANDAL LE PARFUM POUR HOMME",
        "JPG",
        "x",
        "Parfum",
        "Jpg Scandal pour Homme | parfum",
      ],
      [
        "SCANDAL ELIXIR PARFUM FOR HIM",
        "JPG",
        "x",
        "Parfum",
        "Jpg Scandal Elixir For Him | parfum",
      ],
      [
        "INVICTUS ELIXIR PARFUM ELIXIR",
        "Rabanne",
        "x",
        "Parfum",
        "Rabanne Invictus Elixir | parfum",
      ],
      [
        "FAME IN LOVE PARFUM ELIXIR",
        "Rabanne",
        "x",
        "Parfum",
        "Rabanne Fame In Love Elixir | parfum",
      ],
      [
        "BOSS BOTTLED ELIXIR",
        "Hugo Boss",
        "boss-bottled-elixir-parfum-intense",
        "Parfum",
        "Hugo Boss Bottled Elixir | parfum",
      ],
      [
        "LOVEME o vaporizador de perfume Onyx",
        "Tous",
        "loveme-the-onyx-parfum-vaporizador",
        "Parfum",
        "Tous Loveme The Onyx | parfum",
      ],
      // No parfum: the word is in the name.
      [
        "LE PARFUM",
        "Elie Saab",
        "x",
        "Parfum",
        "Elie Saab le Parfum | eau de parfum",
      ],
      [
        "LE PARFUM IN WHITE",
        "Elie Saab",
        "x",
        "Parfum",
        "Elie Saab le Parfum In White | eau de parfum",
      ],
      [
        "LALIQUE LE PARFUM",
        "Lalique",
        "x",
        "Parfum",
        "Lalique le Parfum | eau de parfum",
      ],
      [
        "MON PREMIER PARFUM",
        "Lolita Lempicka",
        "x",
        "Parfum",
        "Lolita Lempicka Mon Premier Parfum | eau de parfum",
      ],
      [
        "TERRACOTTA LE PARFUM",
        "Guerlain",
        "x",
        "Toilette",
        "Guerlain Terracotta le Parfum | eau de toilette",
      ],
      [
        "L’Eau de Parfum",
        "Tous",
        "x",
        "Parfum",
        "Tous Leau de Parfum | eau de parfum",
      ],
      [
        "BAD BOY ELIXIR",
        "Carolina Herrera",
        "x",
        "Parfum",
        "Carolina Herrera Bad Boy Elixir | eau de parfum",
      ],
    ]
  ) {
    assertEquals(
      await named(card({ name, house, slug, kind: `Eau de ${kind}` })),
      [expected],
    );
  }
  // Its set is written the same way in the address.
  assertEquals(
    await named(
      card({
        name: "SCANDAL LE PARFUM POUR HOMME",
        kind: "Eau de Parfum",
        slug: "x",
      }),
      card({
        name: "CASO",
        kind: "Coffret de perfume",
        slug: "scandal-le-parfum-pour-homme-lote",
      }),
    ),
    ["Dior Scandal pour Homme | parfum", "Dior Scandal pour Homme | parfum"],
  );
});

Deno.test("Perfume's Club: what is no perfume is left out", async () => {
  for (
    const [name, kind] of [
      ["SAUVAGE", "Body Mist"],
      ["SAUVAGE", "Body Mist - Perfume para o cabelo"],
      ["SAUVAGE", "Eau de Parfum - Perfume para o cabelo"],
      ["SAUVAGE", "Fragrâncias para bebé - Eau de Toilette"],
      ["CASO DE DNA ROSA", "Eau de Parfum"],
      ["PRIMAVERA COFFRET", "Eau de Toilette"],
      ["Gel perfumado DOLCE", "Eau de Parfum"],
      ["Bálsamo perfumado CHEIROSA", "Eau de Toilette"],
      ["Sólido de bem-estar NEROLI", "Eau de Parfum"],
    ]
  ) assertEquals(await listed(card({ name, kind, slug: "x" })), [], name);
});

Deno.test("Perfume's Club: a set only with a bottle to tell what it is", async () => {
  const bottle = card({
    name: "SAUVAGE",
    kind: "Eau de Toilette",
    slug: "sauvage-edt-vapo",
  });
  const box = (slug: string) =>
    card({ name: "CASO SELVAGEM", kind: "Coffret de perfume", slug });
  assertEquals(await named(box("sauvage-lote-123")), []);
  assertEquals(await named(bottle, box("caso-selvagem")), [
    "Dior Sauvage | eau de toilette",
  ]);
  assertEquals(await named(bottle, box("sauvage-estuche")), [
    "Dior Sauvage | eau de toilette",
    "Dior Sauvage | eau de toilette",
  ]);
});

Deno.test("Perfume's Club: a parfum's set is not the eau de parfum's", async () => {
  const parfum = card({
    name: "EROS PARFUM",
    kind: "Eau de Parfum",
    slug: "eros-parfum-eau-de-parfum-vaporizador",
  });
  const weaker = card({
    name: "EROS",
    kind: "Eau de Parfum",
    slug: "eros-eau-de-parfum-vaporizador",
  });
  const box = card({
    name: "CASO",
    kind: "Caixa de perfumes",
    slug: "eros-parfum-lote",
  });
  assertEquals((await named(weaker, box)).length, 1);
  assertEquals((await named(weaker, parfum, box)).at(-1), "Dior Eros | parfum");
});

Deno.test("Perfume's Club: a scent family only when it is alone", async () => {
  for (
    const [told, family] of [
      ["Amaderado", "Wood & Root"],
      ["Afrutado", "Orchard Fruit"],
      ["Almizcle", "Skin Musk"],
      ["Fresco acuático", "Salt & Mineral"],
      ["&#193;mbar", "Amber & Resin"],
      ["Afrutado/Floral", undefined],
      ["", undefined],
    ]
  ) {
    const [product] = await listed(card({
      name: "X",
      kind: "Eau de Parfum",
      slug: "x",
      family: told,
    }));
    assertEquals(product.family, family, told);
  }
});

Deno.test("Perfume's Club: house after house, a full page by whom it is for", async () => {
  const one = card({ name: "A", kind: "Eau de Parfum", slug: "a" });
  const { asked, get } = shopOf(
    ["zara", "dior"],
    (url) => `<body>${one.repeat(url.includes("dior") ? 56 : 55)}`,
  );
  const places: number[] = [];
  for (let next: number | null = 0; next !== null;) {
    places.push(next);
    ({ next } = await perfumesClub.readList(get, next));
  }
  assertEquals(places, [0, 1, 2, 10]);
  assertEquals(asked, [
    "/sitemap-FM.xml",
    "/pt/perfume/dior/fm/",
    "/pt/perfume/dior/mulher/fms/",
    "/pt/perfume/dior/homem/fms/",
    "/pt/perfume/zara/fm/",
  ]);
  // Fewer houses than when the list was begun.
  assertEquals(await perfumesClub.readList(get, 20), {
    products: [],
    next: null,
  });
});

Deno.test("Perfume's Club: a house without a page does not end the list", async () => {
  for (const error of [new PageGone("x"), new NotAllowed("x")]) {
    const { get } = shopOf(["a", "b"], () => {
      throw error;
    });
    assertEquals(await perfumesClub.readList(get, 0), {
      products: [],
      next: 10,
    });
  }
  const { get } = shopOf(["a", "b"], () => {
    throw new SourcePaused("x");
  });
  await assertRejects(() => perfumesClub.readList(get, 0), SourcePaused);
  await assertRejects(
    () => perfumesClub.readList(shopOf([], () => "").get, 0),
    PageNotUnderstood,
  );
});

Deno.test("Perfume's Club: every size, and the refill apart", () => {
  const page = perfumesClub.parsePage(refill, refillUrl);
  assertEquals(page.brand, "Burberry");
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
      ["193957", "3616302020652", 100, "bottle", 8508, true],
      ["193956", "3616302020676", 50, "bottle", 6213, true],
      ["193955", "3616302020645", 30, "bottle", 4194, true],
      ["193958", "3616302020669", 150, "refill", 8995, true],
    ],
  );
  const { offers } = perfumesClub.parsePage(
    refill.replace("InStock", "OutOfStock"),
    refillUrl,
  );
  assertEquals(offers.map((o) => o.inStock), [false, true, true, true]);
});

Deno.test("Perfume's Club: sets, each with what it holds", () => {
  const { offers } = perfumesClub.parsePage(set, `${setUrl}#eau-de-toilette`);
  assertEquals(
    offers.map((o) => [o.offerType, o.sizeMl, o.priceCents, o.contents]),
    [
      [
        "gift_set",
        200,
        4095,
        "Eau de Toilette 200 ml + Loção Corporal 200 ml + Gel de banho 100 ml + Eau de Toilette 15 ml",
      ],
      [
        "gift_set",
        100,
        3196,
        "Eau de Toilette 100 ml + Desodorante spray 150 ml",
      ],
    ],
  );
  // The same name in another concentration is another perfume.
  for (const other of ["#eau-de-parfum", "#parfum", ""]) {
    assertThrows(
      () => perfumesClub.parsePage(set, setUrl + other),
      PageNotUnderstood,
      "no size",
    );
  }
  // For this shop "Eau de Parfum" is a parfum too.
  const parfums = set.replaceAll("Eau de Toilette", "Eau de Parfum");
  for (const strong of ["eau-de-parfum", "parfum", "elixir"]) {
    const page = perfumesClub.parsePage(parfums, `${setUrl}#${strong}`);
    assertEquals(page.offers.length, 2, strong);
  }
});

Deno.test("Perfume's Club: a page we cannot trust is refused, never guessed", () => {
  for (
    const [html, why] of [
      ["<html></html>", "no product"],
      [refill.replaceAll("p_93556", "p_1"), "the page of"],
      [refill.replaceAll("divBtnCompra_", "x_"), "a size without a name"],
      [refill.replaceAll('"EUR"', '"USD"'), "currency"],
      [refill.replaceAll(/"value": "\d+ ml"/g, '"value": "1 u"'), "no size"],
    ]
  ) {
    assertThrows(
      () => perfumesClub.parsePage(html, refillUrl),
      PageNotUnderstood,
      why,
    );
  }
});
