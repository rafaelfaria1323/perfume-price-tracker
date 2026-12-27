import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { brandAndName, parseName } from "../naming.ts";
import { fixture } from "./fixtures/read.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { acqueProfumeria, readProduct } from "./acque_profumeria.ts";

const at = (handle: string) => `https://acqueprofumeria.it/products/${handle}`;
const noBoxUrl = at("hugo-boss-bottled-night-edt-100ml");
const sizesUrl = at("thierry-mugler-angel-eau-de-parfum");
const noBox = await fixture("acque_no_box.html");
const sizes = await fixture("acque_sizes.html");
const list = await fixture("acque_list.json");

const read = (
  title: string,
  { vendor = "X", text = "", labels = [""] } = {},
) => readProduct(title, vendor, text, labels);

const named = (title: string, vendor = "X", text = "") => {
  const labels = ["50 ml", "75 ml"];
  const product = read(title, { vendor, text, labels });
  const perfume = product && parseName(product.name);
  return perfume
    ? [perfume.title, perfume.concentration, perfume.gender]
    : null;
};

/** The one thing a label says is for sale. */
const sold = (label: string, title = "X Y Eau de Parfum", text = "") => {
  const [offer] = read(title, { labels: [label], text })?.offers ?? [];
  return offer ? [offer.sizeMl, offer.offerType, offer.contents] : null;
};

Deno.test("Acque Profumeria: a new bottle without its box is a tester", () => {
  assertEquals(acqueProfumeria.parsePage(noBox, noBoxUrl), {
    brand: "Hugo Boss",
    offers: [{
      sku: "55553243906431",
      gtin: "0737052352046",
      sizeMl: 100,
      offerType: "tester",
      priceCents: 5990,
      inStock: true,
      contents: null,
    }],
    moreUrls: [],
  });
});

Deno.test("Acque Profumeria: every size, and no barcode that two of them share", () => {
  const { brand, offers } = acqueProfumeria.parsePage(sizes, sizesUrl);
  assertEquals(brand, "Thierry Mugler");
  assertEquals(
    offers.map((o) => [o.sizeMl, o.offerType, o.priceCents, o.gtin]),
    [
      [50, "bottle", 8900, null],
      [25, "bottle", 5490, null],
      // It can be refilled; it is no refill.
      [100, "bottle", 13500, "3439600217094"],
    ],
  );
});

Deno.test("Acque Profumeria: one size sold out, the others not", () => {
  const html = sizes.replace(
    /("price": "54.9"[\s\S]*?)schema\.org\/InStock/,
    "$1schema.org/OutOfStock",
  );
  assertEquals(
    acqueProfumeria.parsePage(html, sizesUrl).offers.map((o) => o.inStock),
    [true, false, true],
  );
});

Deno.test("Acque Profumeria: a miniature beside the bottles is left out", () => {
  const html = sizes.replace('"25ml"', '"5ml (MINIATURA)"');
  assertEquals(
    acqueProfumeria.parsePage(html, sizesUrl).offers.map((o) => o.sizeMl),
    [50, 100],
  );
});

Deno.test("Acque Profumeria: a page we cannot trust is refused, never guessed", () => {
  const bad = [
    "",
    "<html><body>Manutenzione</body></html>",
    noBox.replaceAll('"EUR"', '"USD"'),
    noBox.replace('"price": "59.9"', '"price": "0"'),
    // Another product's page.
    noBox.replaceAll("hugo-boss-bottled-night", "hugo-boss-bottled"),
    // The shop's plainer description of it does not say what each size is.
    noBox.replace('"@graph": [', '"@graph": [,'),
    noBox.replace("?variant=55553243906431", ""),
    // The page now sells another thing than when it was listed.
    noBox.replaceAll("Eau de Toilette 100ml", "Gel Doccia 100ml"),
    noBox.replace("100 ML (PROMO", "125 ML (PROMO"),
  ];
  for (const [i, html] of bad.entries()) {
    assertEquals(html === noBox, false, `${i} is the good page`);
    assertThrows(
      () => acqueProfumeria.parsePage(html, noBoxUrl),
      PageNotUnderstood,
      undefined,
      `${i}`,
    );
  }
});

Deno.test("Acque Profumeria: the list, what is in stock and can be named", async () => {
  const asked: string[] = [];
  const get = (url: string) => (asked.push(url), Promise.resolve(list));
  const { products, next } = await acqueProfumeria.readList(get, 3);
  assertEquals(asked, [
    "https://acqueprofumeria.it/products.json?limit=250&page=4",
  ]);
  assertEquals(next, 4);
  assertEquals(
    products.map(({ url, name }) => {
      const { title, gender, offerType } = parseName(name!)!;
      return [url.split("/products/")[1], title, gender, offerType];
    }),
    [
      ["hugo-boss-bottled-night-edt-100ml", "Hugo Boss Bottled Night", "m"]
        .concat("tester"),
      ["coach-dreams-moonlight-eau-de-parfum-90ml", "Coach Dreams Moonlight"]
        .concat("w", "tester"),
      ["thierry-mugler-angel-eau-de-parfum", "Mugler Angel", "w", "bottle"],
      ["givenchy-l-interdit-cofanetto-edp-50ml", "Givenchy Linterdit", "w"]
        .concat("gift_set"),
      ["hermes-terre-d-hermes-eau-de-toilette", "Hermes Terre Dhermes", "m"]
        .concat("gift_set"),
      ["lattafa-yara-tous-eau-de-parfum-100ml", "Lattafa Yara Tous", "w"]
        .concat("bottle"),
    ],
  );
});

Deno.test("Acque Profumeria: the list ends with an empty page, and nothing else", async () => {
  const answer = (body: string) =>
    acqueProfumeria.readList(() => Promise.resolve(body), 6);
  assertEquals(await answer('{"products":[]}'), { products: [], next: null });
  for (const body of ["<html></html>", "{}", '{"products":{}}']) {
    await assertRejects(() => answer(body), PageNotUnderstood);
  }
});

Deno.test("Acque Profumeria: what a size's label says", () => {
  for (
    const label of [
      "90 ML (PROMO/SENZA SCATOLA)",
      "90ML(PROMO/SENSA SCATOLA)",
      "90 ML (PROMO /SENZA SCATOLA",
      "90ML(PROMO/SENZA SCATROLA)",
      "90ml (NO SCATOLA)",
      "90ML (PROMO-NO SCATOLA)",
      // The shop's word for a tester, which its page explains.
      "90ml (PROMO/SCARTATO)",
      "90ml (Tester)",
    ]
  ) assertEquals(sold(label), [90, "tester", null], label);
  for (
    const label of [
      "90 ml",
      "90ML",
      // Its box, opened.
      "90ML (SENZA CELLOPHANE)",
      "90ml (PROMO NO CELOPHANNE)",
      "90ml (RIFILLABLE)",
    ]
  ) assertEquals(sold(label), [90, "bottle", null], label);
  assertEquals(sold("90ML REFILL"), [90, "refill", null]);
  assertEquals(sold("90ml+ Gel Doccia 80ml"), [
    90,
    "gift_set",
    "90ml + Gel Doccia 80ml",
  ]);
  assertEquals(sold("", "X Y Eau de Parfum Unisex 90ml Ricarica – Cuoiata"), [
    90,
    "refill",
    null,
  ]);
  // Samples, and what we do not know.
  for (
    const label of [
      "7 ml (MINIATURA)",
      "TRAVEL 8ML",
      "5ml",
      "90ml (PROMO)",
      "Confezione",
    ]
  ) assertEquals(sold(label), null, label);
});

Deno.test("Acque Profumeria: a size the label leaves out", () => {
  const title = "X Y Eau de Parfum 90 ml – Profumo Donna";
  assertEquals(sold("", title), [90, "bottle", null]);
  assertEquals(sold("PROMO/SENZA SCATOLA", title), [90, "tester", null]);
  assertEquals(sold("100L (PROMO/SENZA SCATOLA)", title), [90, "tester", null]);
  assertEquals(sold("90 (SENZA CELLOPHANE)", title), [90, "bottle", null]);
  assertEquals(sold("", "X Y Eau de Parfum", "Formato: 80 ml"), [
    80,
    "bottle",
    null,
  ]);
  // The page runs the lines of its text together.
  assertEquals(
    sold("", "X Y Eau de Parfum", "Eau de ParfumFormato: 80 mlGenere: Uomo"),
    [80, "bottle", null],
  );
  assertEquals(sold("", "X Y Eau de Parfum"), null);
  // Two of them, one size said: whose is it?
  assertEquals(
    read(title, { labels: ["PROMO/SENZA SCATOLA", "90 ml"] })?.offers
      .map((o) => o?.sizeMl),
    [undefined, 90],
  );
});

Deno.test("Acque Profumeria: sizes that disagree are nobody's", () => {
  const title = "X Y Eau de Parfum 100 ml – Profumo Donna";
  assertEquals(sold("125 ML (PROMO/SENZA SCATOLA)", title), null);
  assertEquals(sold("", title, "Formato: 125 ml"), null);
  // Several sizes: the title names one of them.
  assertEquals(
    read(title, { labels: ["50 ml", "100 ml"] })?.offers.map((o) => o?.sizeMl),
    [50, 100],
  );
});

Deno.test("Acque Profumeria: its text says what the label does not", () => {
  const title = "X Y Eau de Parfum 80 ml – Profumo Donna";
  assertEquals(sold("", title, "Formato: 80 ml (TESTER/PROMO)"), [
    80,
    "tester",
    null,
  ]);
  assertEquals(sold("", title, "PRODOTTO ORIGINALE SENZA SCATOLA"), [
    80,
    "tester",
    null,
  ]);
  const promo = "GLI ARTICOLI PROMO SONO PRIVI DI SCATOLA PROPRIA";
  assertEquals(sold("", title, promo), [80, "tester", null]);
  // Of several sizes, it does not say which one.
  for (const text of [promo, "Tester senza scatola", "Nota: senza tappo"]) {
    assertEquals(
      read(title, { labels: ["50 ml", "80 ml", "30 ml (TESTER)"], text })
        ?.offers.map((o) => o?.offerType),
      ["bottle", "bottle", "tester"],
      text,
    );
  }
  for (
    const text of [
      "Confezione: Senza scatola e senza tappo",
      "Manca inoltre il tappo.",
      "fornito senza tappo (no cap)",
      "⚠️ Nota: No tappo",
      "questo articolo è privo di tappo",
    ]
  ) {
    assertEquals(
      sold("80 ML (PROMO/SENZA SCATOLA)", title, text),
      [80, "tester", "no cap"],
      text,
    );
  }
  // Without its cap it is no full bottle either.
  assertEquals(sold("80 ml", title, "fornito senza tappo"), [
    80,
    "tester",
    "no cap",
  ]);
  assertEquals(sold("80 ml", title, "vetro con tappo dorato"), [
    80,
    "bottle",
    null,
  ]);
});

Deno.test("Acque Profumeria: gift sets", () => {
  const set = (title: string, label = "") => sold(label, title);
  assertEquals(
    set(
      "Givenchy L'Interdit Eau de Parfum Cofanetto 50 ml – Set Regalo Donna con Crema Corpo e Gel Doccia",
    ),
    [50, "gift_set", "Crema Corpo e Gel Doccia"],
  );
  assertEquals(
    set(
      "Coach Eau de Parfum Donna Cofanetto 50ml + Latte Corpo 100ml – Fragranza Floreale e Ambrata",
    ),
    [50, "gift_set", "50ml + Latte Corpo 100ml"],
  );
  assertEquals(
    set("Ducati Ice 100 ML Eau de Toilette Da Uomo + Bagnodoccia 300ML"),
    [100, "gift_set", "100 ML + Bagnodoccia 300ML"],
  );
  assertEquals(
    set("Rabanne Phantom Eau de Toilette 100 ml + 20 ml – Profumo Uomo"),
    [100, "gift_set", "100 ml + 20 ml"],
  );
  // Its size is not said: a set may do without.
  assertEquals(
    set("Hugo Boss Bottled Eau de Toilette Cofanetto – Set Regalo Uomo"),
    [null, "gift_set", null],
  );
  const two = read(
    "Paco Rabanne 1 Million Eau de Toilette Cofanetto 100 ml – Set Regalo Uomo con Deo e Travel Spray",
    { labels: ["Confezione 1", "Confezione 2"] },
  );
  assertEquals(two?.offers.map((o) => [o?.sizeMl, o?.offerType]), [
    [100, "gift_set"],
    [100, "gift_set"],
  ]);
});

Deno.test("Acque Profumeria: its names", () => {
  const cases: [string, string, (string | null)[]][] = [
    // What follows the dash describes; only for whom it is counts.
    [
      "Versace Eros Eau de Toilette 100 ml – Profumo Uomo Fougère Intenso",
      "Versace",
      ["Versace Eros", "eau de toilette", "m"],
    ],
    [
      "Trussardi My Name Eau de Parfum da donna 100ml - Profumo Donna Floreale",
      "Trussardi",
      ["Trussardi My Name", "eau de parfum", "w"],
    ],
    [
      "Trussardi Sound of Donna Eau de Parfum 100ml donna - Profumo Donna",
      "Acque Profumeria",
      ["Trussardi Sound of Donna", "eau de parfum", "w"],
    ],
    [
      'Moschino "Uomo?" Eau de Toilette Unisex – Profumo Legnoso 75ml 125ml',
      "Moschino",
      ["Moschino Uomo", "eau de toilette", "m"],
    ],
    [
      "Azzaro Pour Homme Eau de Toilette per uomo",
      "Azzaro",
      ["Azzaro pour Homme", "eau de toilette", "m"],
    ],
    // The strength after the concentration is the name's.
    [
      "Gucci Guilty Eau de Parfum Intense Pour Femme 90 ml – Profumo Donna",
      "GUCCI",
      ["Gucci Guilty Intense pour Femme", "eau de parfum", "w"],
    ],
    [
      "Azzaro The Most Wanted Eau de Parfum intense 50ml uomo",
      "Azzaro",
      ["Azzaro The Most Wanted Intense", "eau de parfum", "m"],
    ],
    [
      "Mugler Alien Eau de Parfum Ricaricabile 30ml – Profumo Donna",
      "Mugler",
      ["Mugler Alien", "eau de parfum", "w"],
    ],
    [
      "Chloé L'Eau de Parfum Lumineuse Donna 100ml – Floreale Agrumata",
      "Chloé",
      ["Chloe Lumineuse", "eau de parfum", "w"],
    ],
    // The last concentration is the bottle's.
    [
      "Elie Saab Le Parfum Eau de Parfum 90 ml – Profumo Donna",
      "Elie Saab",
      ["Elie Saab le Parfum", "eau de parfum", "w"],
    ],
    [
      "Alvarez Gomez Agua De Colonia Concentrada 150ml Unisex",
      "Alvarez Gomez",
      ["Alvarez Gomez Concentrada", "eau de cologne", ""],
    ],
    // The shop puts it under Montale.
    [
      "Mancera Sicily Eau de Parfum 120 ml – Profumo Unisex",
      "MONTALE",
      ["Mancera Sicily", "eau de parfum", ""],
    ],
    // How the shop writes some houses, and how the others do.
    [
      "Christian Dior Homme Intense Eau de Parfum 100ml",
      "Dior",
      ["Dior Homme Intense", "eau de parfum", ""],
    ],
    [
      "Christian Dior Dior Homme Eau de Toilette 100ml",
      "Dior",
      ["Dior Homme", "eau de toilette", "m"],
    ],
    [
      "Mont Blanc Legend Eau de Toilette 100 ml",
      "Montblanc",
      ["Montblanc Legend", "eau de toilette", ""],
    ],
    [
      "LiuJo Lovely Me Eau de Parfum da donna 100ml",
      "Liu Jo",
      ["Liu Jo Lovely Me", "eau de parfum", "w"],
    ],
    [
      "Armani Emporio Diamonds Eau de Parfum 100 ml",
      "Giorgio Armani",
      ["Armani Diamonds", "eau de parfum", ""],
    ],
    [
      "Philipp Plein The $kull Eau de Parfum Black 125 ml",
      "Philipp Plein",
      ["Philipp Plein The Skull Black", "eau de parfum", ""],
    ],
    [
      "Gucci Guilty Elixir de Parfum Pour Femme 60 ml",
      "GUCCI",
      ["Gucci Guilty Elixir pour Femme", "parfum", "w"],
    ],
    // Its house is the shop's own word, or missing from the title.
    [
      "Terre D'Hermès Eau de Toilette Cofanetto – Set Regalo Uomo",
      "Acque Profumeria",
      ["Hermes Terre Dhermes", "eau de toilette", "m"],
    ],
    [
      "Cipria Pour Femme Eau de Toilette 100ml",
      "Levco Group",
      ["Levco Group Cipria pour Femme", "eau de toilette", "w"],
    ],
  ];
  for (const [title, vendor, expected] of cases) {
    assertEquals(named(title, vendor), expected, title);
  }
  // For whom it is, from the text when the title does not say.
  const plain = "Burberry London Eau de Parfum 100 ml";
  assertEquals(named(plain, "Burberry", "Genere: DonnaFamiglia")?.[2], "w");
  assertEquals(named(plain, "Burberry", "100 mlGenere: Uomo")?.[2], "m");
  assertEquals(named(plain, "Burberry", "Eau de Parfum da Donna")?.[2], "w");
  assertEquals(named(plain, "Burberry", "un profumo donna")?.[2], "w");
  assertEquals(named(plain, "Burberry", "Genere: Unisex")?.[2], "");
});

Deno.test("Acque Profumeria: the house, when the shop puts its own name there", () => {
  const house = (title: string, vendor: string, text = "") => {
    const product = read(`${title} Eau de Parfum 50 ml`, { vendor, text })!;
    const perfume = parseName(product.name)!;
    return brandAndName(perfume.title, product.brand);
  };
  const text = "Scheda prodotto Marca: Adolfo Dominguez Concentrazione: Eau";
  assertEquals(
    house("Adolfo Domínguez U Black", "Acque Profumeria", text),
    { brand: "Adolfo Dominguez", name: "U Black" },
  );
  // Nobody says it: the name is whole, and another shop may know.
  assertEquals(house("Trussardi Donna", "Acque Profumeria"), {
    brand: "",
    name: "Trussardi Donna",
  });
  assertEquals(house("Nabeel Oud", "Nabeel Parfums"), {
    brand: "Nabeel",
    name: "Oud",
  });
  assertEquals(house("Armani Privé Cuir Nu", "Giorgio Armani"), {
    brand: "Giorgio Armani",
    name: "Prive Cuir Nu",
  });
});

Deno.test("Acque Profumeria: what is no new, full perfume is left out", () => {
  for (
    const title of [
      "Chopard Happy Lemon Dulci Eau de Parfum Donna – Miniatura 10ml Fragranza Fresca",
      "Reminiscence Rem Trio Eau de Toilette 3x20ml – Vaporizzatori da Borsa",
      "Estée Lauder Cinnabar Eau de Parfum 50ml Vintage – Profumo Donna Raro",
      "Krizia Uomo Eau de Toilette 100 ml – Profumo Uomo Aromatico Vintage 1984",
      "Hermès Terre d'Hermès Gel Doccia 200 ml – Shower Gel Uomo",
      "Victoria's Secret Amour Body Mist Donna 250ml – Eau de Parfum",
      "X Eau de Parfum Deodorante 150 ml",
      `X ${"a ".repeat(200)} Eau de Parfum 50 ml`,
      "Serge Lutens Dans le Bleu qui Pétille 100 ml – Profumo Unisex",
      "Christian Dior Dior Homme Cologne 125ml – Profumo Uomo",
    ]
  ) assertEquals(named(title), null, title);
});

Deno.test("Acque Profumeria: a bottle from years ago is left out", () => {
  const title = "Cerruti 1881 Amber Eau de Toilette 50 ml – Profumo Uomo";
  for (
    const text of [
      "⚠ PRODOTTO VINTAGE — Edizione del 1997",
      "Edizione: Vintage",
      "Edizione Limitata Vintage Sigillata",
    ]
  ) assertEquals(sold("", title, text), null, text);
  assertEquals(sold("", title, "dal fascino vintage"), [50, "bottle", null]);
});

Deno.test("Acque Profumeria: two concentrations for one bottle are nobody's", () => {
  const title = "Dior Miss Dior Eau de Parfum 20 ml – Profumo Donna";
  const says = (text: string) => sold("", title, `Concentrazione: ${text}`);
  assertEquals(says("Eau de Toilette  Formato: 20 ml"), null);
  assertEquals(says("Parfum  Formato: 20 ml"), null);
  assertEquals(says("Eau de ParfumFormato: 20 ml"), [20, "bottle", null]);
  assertEquals(says("alta"), [20, "bottle", null]);
});

Deno.test("Acque Profumeria: a barcode of 12 digits", () => {
  const html = noBox.replace('"gtin13": "0', '"gtin12": "');
  assertEquals(
    acqueProfumeria.parsePage(html, noBoxUrl).offers[0].gtin,
    "0737052352046",
  );
});

Deno.test("Acque Profumeria: the scent family its list tells", async () => {
  const { products } = await acqueProfumeria.readList(
    () => Promise.resolve(list),
    0,
  );
  const families = products.map((
    p,
  ) => [p.url.split("/products/")[1], p.family]);
  assertEquals(families.filter(([, family]) => family), [
    ["thierry-mugler-angel-eau-de-parfum", "Amber & Resin"],
  ]);
  const told = async (body: string) => {
    const [product] = JSON.parse(list).products;
    const { products } = await acqueProfumeria.readList(
      () =>
        Promise.resolve(
          JSON.stringify({ products: [{ ...product, body_html: body }] }),
        ),
      0,
    );
    return products[0].family;
  };
  assertEquals(
    await told("<li>Famiglia olfattiva muschiata floreale, ipnotica</li>"),
    "Skin Musk",
  );
  assertEquals(
    await told("Genere: Donna<br>✓ Famiglia olfattiva: Floreale Fresco<br>"),
    "Petal Garden",
  );
  assertEquals(
    await told("<p>La sua famiglia olfattiva unisce note agrumate</p>"),
    undefined,
  );
});
