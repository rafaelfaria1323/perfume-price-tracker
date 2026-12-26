import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { NotAllowed, PageGone, SourcePaused } from "../fetcher.ts";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { douglas } from "./douglas.ts";
import { fixture } from "./fixtures/read.ts";

const shop = "https://www.douglas.pt";
const sizes = await fixture("douglas_sizes.html");
const sizesUrl = `${shop}/p/rabanne-invictus-eau-de-toilette-1301323`;
const set = await fixture("douglas_set.html");
const setUrl =
  `${shop}/p/giorgio-armani-code-homme-parfum-spray-125ml-set-1281475`;
const one = await fixture("douglas_one.html");
const oneUrl = `${shop}/p/yves-saint-laurent-l-homme-edp-spray-487137`;
const line = await fixture("douglas_line.html");

const xml = (...paths: string[]) =>
  paths.map((path) => `<url><loc>${shop}${path}</loc></url>`).join("");

/** A shop with these pages; another one is an error. */
function shopOf(pages: Record<string, string | Error>) {
  const asked: string[] = [];
  const get = (url: string) => {
    const path = url.replace(shop, "");
    asked.push(path);
    const page = pages[path];
    return page === undefined || page instanceof Error
      ? Promise.reject(page ?? new Error(`asked for ${path}`))
      : Promise.resolve(page);
  };
  return { asked, get };
}

const listed = async (...slugs: string[]) =>
  (await douglas.readList(
    shopOf({ "/products-0.xml": xml(...slugs.map((slug) => `/p/${slug}`)) })
      .get,
    0,
  )).products;

Deno.test("Douglas: one address for each perfume, the newest", async () => {
  assertEquals(
    await listed(
      "rabanne-invictus-eau-de-toilette-011099",
      "rabanne-invictus-eau-de-toilette-1301323",
      "rabanne-invictus-eau-de-toilette-753760",
      "rabanne-invictus-eau-de-toilette-1399999m",
      "lancome-teint-miracle-995156",
    ),
    [{ url: sizesUrl, name: "rabanne invictus eau de toilette" }],
  );
});

Deno.test("Douglas: names", async () => {
  for (
    const [slug, expected] of [
      [
        "giorgio-armani-code-homme-parfum-spray-125ml-set",
        "Armani Code | parfum m gift_set",
      ],
      [
        "giorgio-armani-acqua-di-gio-homme-profondo-eau-de-parfum-spray",
        "Armani Acqua di Gio Profondo | eau de parfum m bottle",
      ],
      [
        "yves-saint-laurent-l-homme-edp-spray",
        "Yves Saint Laurent Lhomme | eau de parfum m bottle",
      ],
      [
        "dior-sauvage-eau-de-parfum-eau-de-parfum-recarregavel-notas-citricas-e-abaunilhadas",
        "Dior Sauvage | eau de parfum  bottle",
      ],
      [
        "dior-j-adore-l-or-perfume-notas-florais",
        "Dior Jadore Lor | parfum  bottle",
      ],
      [
        "dior-sauvage-extrait-notas-amadeiradas",
        "Dior Sauvage Extrait | parfum  bottle",
      ],
      ["dior-dior-homme-cologne", "Dior Homme | eau de cologne m bottle"],
      [
        "rabanne-fame-eau-de-parfum-recarga",
        "Rabanne Fame | eau de parfum  refill",
      ],
      [
        "rabanne-phantom-elixir-parfum-intense-refill-bottle",
        "Rabanne Phantom Elixir Intense | parfum  refill",
      ],
      [
        "rabanne-1-million-men-eau-de-toilette-spray-50-ml-set",
        "Rabanne 1 Million | eau de toilette m gift_set",
      ],
      [
        "dolce-gabbana-the-one-men-eau-de-parfum-intense",
        "Dolce Gabbana The One For Men Intense | eau de parfum m bottle",
      ],
      [
        "clinique-happy-perfume-spray",
        "Clinique Happy | eau de parfum  bottle",
      ],
      [
        "hugo-boss-boss-bottled-elixir",
        "Hugo Boss Bottled Elixir | parfum  bottle",
      ],
      [
        "giorgio-armani-armani-code-eau-de-parfum",
        "Armani Code Femme | eau de parfum w bottle",
      ],
      [
        "gucci-guilty-homme-parfum-spray",
        "Gucci Guilty pour Homme | parfum m bottle",
      ],
      [
        "issey-miyake-l-eau-d-issey-homme-eau-de-toilette",
        "Issey Miyake Leau Dissey pour Homme | eau de toilette m bottle",
      ],
      [
        "givenchy-l-interdit-elixir",
        "Givenchy Linterdit Elixir | eau de parfum  bottle",
      ],
      [
        "rabanne-1-million-elixir",
        "Rabanne 1 Million Elixir | parfum  bottle",
      ],
      [
        "lancome-la-vie-est-belle-elixir-spray",
        "Lancome la Vie Est Belle Elixir | eau de parfum  bottle",
      ],
      [
        "jean-paul-gaultier-la-belle-eau-de-parfum-spray-edicao-limitada-2025",
        "Jean Paul Gaultier la Belle | eau de parfum  bottle",
      ],
      [
        "guerlain-aqua-allegoria-nerolia-vetiver-edt-refill",
        "Guerlain Aqua Allegoria Nerolia Vetiver | eau de toilette  refill",
      ],
    ]
  ) {
    const [product] = await listed(`${slug}-123`);
    const name = parseName(product.name!)!;
    assertEquals(
      `${name.title} | ${name.concentration} ${name.gender} ${name.offerType}`,
      expected,
      slug,
    );
  }
});

Deno.test("Douglas: what is no perfume, or does not say which", async () => {
  assertEquals(
    await listed(
      ...[
        "rituals-hair-perfume",
        "hermes-edt-vapo-recharge",
        "chanel-eau-de-parfum-vaporizador",
        "carolina-herrera-good-girl-hair-mist-edp-spray",
        "rabanne-parfum-deo-stick",
        "kylie-cosmetics-tint-elixir-foundation",
        "la-prairie-harmony-l-extrait",
        "lancome-l-extrait-eau-florale",
        "douglas-collection-travel-perfume-atomizer",
        "a-derma-creme-solar-rosto-sem-perfume-spf-50",
        "ariana-grande-cloud-eau-de-parfum-mini-roller-ball-set",
        "kerastase-elixir-oil-refill",
      ].map((slug) => `${slug}-1`),
    ),
    [],
  );
});

const brands = xml(
  "/b/chanel/",
  "/b/chanel/perfumes-femininos/",
  "/b/chanel/perfumes-femininos/coco/",
  "/b/chanel/perfumes-masculinos/bleu-de-chanel/",
  "/b/chanel/maquilhagem/olhos/",
  "/b/armani/perfumes-femininos/si/",
);

Deno.test("Douglas: Chanel's names are on the pages of its lines", async () => {
  const products = xml("/p/dior-sauvage-eau-de-toilette-1");
  const { asked, get } = shopOf({
    "/products-0.xml": products,
    "/brands-0.xml": brands,
    "/b/chanel/perfumes-femininos/coco/": line,
    "/b/chanel/perfumes-masculinos/bleu-de-chanel/": new PageGone("/b/x"),
  });
  assertEquals((await douglas.readList(get, 0)).next, 1);
  const first = await douglas.readList(get, 1);
  assertEquals(first.next, 2);
  assertEquals(
    first.products.slice(0, 3).map(({ url, name }) => [url, name]),
    [
      [
        `${shop}/p/chanel-eau-de-parfum-intense-vaporizador-066851`,
        "Chanel COCO MADEMOISELLE intense eau de parfum",
      ],
      [
        `${shop}/p/chanel-eau-de-parfum-vaporizador-917000`,
        "Chanel COCO MADEMOISELLE eau de parfum",
      ],
      [
        `${shop}/p/chanel-eau-de-toilette-vaporizador-123801`,
        "Chanel COCO MADEMOISELLE eau de toilette",
      ],
    ],
  );
  // One line without a page says nothing about the others.
  assertEquals(await douglas.readList(get, 2), { products: [], next: null });
  assertEquals(asked.filter((path) => path === "/brands-0.xml").length, 1);
  assertEquals(await douglas.readList(get, 3), { products: [], next: null });
});

Deno.test("Douglas: Chanel's lines in the words the other shops use", async () => {
  const card = (name: string, slug: string, category = "") =>
    `<a href="${shop}/p/${slug}-1" class="product-name stretched-link" title="x"> <span class="e-product-line">${name}</span> <span class="e-product-category">${category}</span> </a>`;
  const { get } = shopOf({
    "/brands-0.xml": xml("/b/chanel/perfumes-femininos/coco/"),
    "/b/chanel/perfumes-femininos/coco/": [
      card("N°5 L&#039;EAU", "chanel-eau-de-toilette-vaporizador"),
      card("N°19 POUDRÉ", "chanel-eau-de-parfum-vaporizador"),
      card("GABRIELLE CHANEL", "chanel-gabrielle-chanel-eau-de-parfum"),
      card("GABRIELLE CHANEL", "chanel-essence-eau-de-parfum-vaporizador"),
      card("BLEU DE CHANEL ", "chanel-parfum-vaporizador"),
      card("COCO CRUSH", "chanel-ambarado-intenso", "Eau de Parfum"),
      card("ALLURE HOMME SPORT", "chanel-colonia-vaporizador"),
      card("N°5", "chanel-n05-le-parfum-cheveux"),
      card("COCO", "chanel-eau-de-parfum-twist-and-spray"),
      card("COCO", "chanel-eau-de-parfum-vaporizador-recarregavel"),
      card("COCO", "chanel-leite-hidratante"),
    ].join("\n"),
  });
  const { products } = await douglas.readList(get, 1);
  assertEquals(
    products.map(({ name }) => {
      const { title, concentration } = parseName(name!)!;
      return `${title} | ${concentration}`;
    }),
    [
      "Chanel 5 Leau | eau de toilette",
      "Chanel N19 Poudre | eau de parfum",
      "Chanel Gabrielle | eau de parfum",
      "Chanel Gabrielle Essence | eau de parfum",
      "Chanel Bleu | parfum",
      "Chanel Coco Crush | eau de parfum",
      "Chanel Allure Homme Sport | eau de cologne",
    ],
  );
});

Deno.test("Douglas: lists that are not understood", async () => {
  await assertRejects(
    () => douglas.readList(shopOf({ "/products-0.xml": "<html>" }).get, 0),
    PageNotUnderstood,
  );
  await assertRejects(
    () => douglas.readList(shopOf({ "/brands-0.xml": xml("/b/dior/") }).get, 1),
    PageNotUnderstood,
  );
  const coco = "/b/chanel/perfumes-femininos/coco/";
  for (const error of [new SourcePaused("HTTP 429"), new TypeError("net")]) {
    await assertRejects(() =>
      douglas.readList(
        shopOf({ "/brands-0.xml": brands, [coco]: error }).get,
        1,
      )
    );
  }
  const closed = shopOf({
    "/brands-0.xml": brands,
    [coco]: new NotAllowed("/b/x"),
  });
  assertEquals(await douglas.readList(closed.get, 1), {
    products: [],
    next: 2,
  });
});

const offer = {
  gtin: null,
  offerType: "bottle" as const,
  inStock: true,
  contents: null,
};

Deno.test("Douglas: a page with several sizes", () => {
  assertEquals(douglas.parsePage(sizes, sizesUrl), {
    brand: "Rabanne",
    offers: [
      { ...offer, sku: "753760", sizeMl: 50, priceCents: 5799, inStock: false },
      { ...offer, sku: "1287833", sizeMl: 30, priceCents: 4399 },
      {
        ...offer,
        sku: "794796",
        sizeMl: 150,
        priceCents: 6320,
        inStock: false,
      },
      { ...offer, sku: "753762", sizeMl: 100, priceCents: 7599 },
      // The only barcode on the page is its own size's.
      {
        ...offer,
        sku: "1301323",
        gtin: "3349668680986",
        sizeMl: 100,
        priceCents: 7599,
      },
    ],
    moreUrls: [],
  });
});

Deno.test("Douglas: the barcode is of the size the page shows", () => {
  // Asked for one size, the shop may show another.
  const other = (id: string) =>
    sizes.replace(/(rel="canonical".*-)1301323/, `$1${id}`);
  const withCode = (html: string) =>
    douglas.parsePage(html, sizesUrl).offers.filter(({ gtin }) => gtin)
      .map(({ sku }) => sku);
  assertEquals(withCode(other("753760")), ["753760"]);
  assertEquals(withCode(other("999")), []);
  assertEquals(withCode(sizes.replace(/<link.*/, "")), []);
});

Deno.test("Douglas: a page with one size, and a gift set", () => {
  assertEquals(douglas.parsePage(one, oneUrl), {
    brand: "Yves Saint Laurent",
    offers: [{
      ...offer,
      sku: "487137",
      gtin: "3614273668743",
      sizeMl: 100,
      priceCents: 10100,
    }],
    moreUrls: [],
  });
  const [box] = douglas.parsePage(set, setUrl).offers;
  assertEquals(box, {
    ...offer,
    sku: "1281475",
    gtin: "3614274824506",
    sizeMl: 125,
    offerType: "gift_set",
    priceCents: 14000,
  });
  // Some pages have the size only where it is chosen.
  const elsewhere = one.replace(/<span class="Size".*/, "").replace(
    "</body>",
    '<span class="wns-pdp-variant-row__name"> 200 ml </span></body>',
  );
  assertEquals(douglas.parsePage(elsewhere, oneUrl).offers[0].sizeMl, 200);
  assertEquals(
    douglas.parsePage(one.replaceAll("Edp Spray", "Edp Recarga"), oneUrl)
      .offers[0].offerType,
    "refill",
  );
});

Deno.test("Douglas: a scent family only when it is the only one", () => {
  const single = one.replace("amadeirado, aromático", "amadeirado");
  assertEquals(douglas.parsePage(single, oneUrl).family, "Wood & Root");
  assertEquals(douglas.parsePage(one, oneUrl).family, undefined);
});

Deno.test("Douglas: the address of an older size gives way to the newest", () => {
  // The list has the newest: both would show every size twice.
  assertThrows(
    () => douglas.parsePage(sizes, sizesUrl.replace("1301323", "753762")),
    PageGone,
  );
  // Chanel's addresses are all alike, and its list has the page's first.
  const chanel = sizes.replaceAll("rabanne-invictus", "chanel");
  assertEquals(
    douglas.parsePage(chanel, `${shop}/p/chanel-eau-de-toilette-753762`).offers
      .length,
    5,
  );
});

Deno.test("Douglas: pages that are not understood", () => {
  for (
    const [html, url] of [
      ["<html></html>", oneUrl],
      [one, sizesUrl],
      [sizes, oneUrl],
      [one.replace(">EUR<", ">USD<"), oneUrl],
      [one.replace(">101<", "><"), oneUrl],
      [one.replace(" 100 ml", "1 und."), oneUrl],
    ]
  ) {
    assertThrows(() => douglas.parsePage(html, url), PageNotUnderstood);
  }
});
