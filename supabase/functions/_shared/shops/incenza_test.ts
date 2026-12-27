import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { parseName } from "../naming.ts";
import { PageNotUnderstood } from "./adapter.ts";
import { fixture } from "./fixtures/read.ts";
import { incenza } from "./incenza.ts";

const shop = "https://www.incenza.com";
const sizes = await fixture("incenza_sizes.html");
const sizesUrl =
  `${shop}/parfums/parfum-hermes/parfum-homme-hermes/terre-d-hermes-/29199-terre-d-hermes-eau-de-toilette.html`;
const set = await fixture("incenza_set.html");
const setUrl =
  `${shop}/parfums/parfum-chloe/parfum-femme-chloe/nomade/176356-nomade-coffret-eau-de-parfum-50-ml-noel-2026.html`;

async function listed(start: number, ...urls: string[]) {
  const asked: string[] = [];
  const { products, next } = await incenza.readList((url) => {
    asked.push(url);
    return Promise.resolve(
      urls.map((url) => `<url><loc><![CDATA[${url}]]></loc></url>`).join(""),
    );
  }, start);
  return { products, next, asked };
}

/** "Title | strength gender type"; "-" for what is not taken. */
async function named(path: string) {
  const { products } = await listed(
    0,
    `${shop}/parfums/${path}.html`,
    sizesUrl,
  );
  const [product] = products.filter(({ url }) => url !== sizesUrl);
  const name = product && parseName(product.name!);
  return name
    ? `${name.title} | ${name.concentration} ${name.gender} ${name.offerType}`
    : "-";
}

Deno.test("Incenza: two requests for the whole list", async () => {
  const first = await listed(
    0,
    `${shop}/`,
    `${shop}/soins/visage/1-creme-eau-de-parfum.html`,
    sizesUrl,
    `${shop}/img/p/29199.jpg`,
  );
  assertEquals(first, {
    products: [{
      url: sizesUrl,
      name: "hermes terre d hermes eau de toilette para homem",
    }],
    next: 1,
    asked: [`${shop}/1_fr_0_sitemap.xml`],
  });
  const last = await listed(1, sizesUrl);
  assertEquals([last.next, last.asked], [null, [
    `${shop}/1_fr_1_sitemap.xml`,
  ]]);
  await assertRejects(() => listed(0, `${shop}/`), PageNotUnderstood);
});

Deno.test("Incenza: names as the other shops write them", async () => {
  for (
    const [path, expected] of [
      [
        "parfum-dior/parfum-homme-dior/sauvage/118868-sauvage-eau-de-toilette-flacon-recharge",
        "Dior Sauvage | eau de toilette m refill",
      ],
      [
        "parfum-dior/parfum-homme-dior/sauvage/1-sauvage-eau-de-parfum-notes-hesperidees-et-vanillees",
        "Dior Sauvage | eau de parfum m bottle",
      ],
      [
        "parfum-kilian-paris/parfum-mixte-kilian-paris/les-bois-de-cave/168676-straight-to-heaven-eau-de-parfum",
        "Kilian Straight To Heaven | eau de parfum  bottle",
      ],
      [
        "parfum-givenchy/parfum-homme-givenchy/gentleman-society/166198-gentleman-society-eau-de-parfum-ambree",
        "Givenchy Gentleman Society Ambree | eau de parfum m bottle",
      ],
      [
        "parfum-givenchy/parfum-homme-givenchy/gentleman-society/1-gentleman-society-coffret-eau-de-parfum-extreme",
        "Givenchy Gentleman Society Extreme | eau de parfum m gift_set",
      ],
      [
        "parfum-brioni/parfum-homme-brioni/brioni/156350-brioni-coffret-eau-de-parfum-eclat",
        "Brioni Eclat | eau de parfum m gift_set",
      ],
      [
        "parfum-hugo-boss/parfum-homme-hugo-boss/boss-the-scent/169927-boss-the-scent-coffret-eau-de-toilette-et-gel-douche",
        "Hugo Boss The Scent | eau de toilette m gift_set",
      ],
      [
        "parfum-givenchy/parfum-femme-givenchy/l-interdit/181105-l-interdit-coffret-eau-de-parfum-rouge-et-mascara",
        "Givenchy Linterdit | eau de parfum w gift_set",
      ],
      [
        "parfum-versace/parfum-femme-versace/eros-pour-femme/171104-eros-coffret-eau-de-toilette-50-ml",
        "Versace Eros | eau de toilette m gift_set",
      ],
      [
        "parfum-versace/parfum-femme-versace/eros-pour-femme/74014-eros-pour-femme-eau-de-parfum",
        "Versace Eros pour Femme | eau de parfum w bottle",
      ],
      [
        "parfum-frederic-malle/la-collection-haute-parfumerie/170572-portrait-of-a-lady-coffret-parfum-et-gel-douche",
        "Frederic Malle Portrait of A Lady | eau de parfum  gift_set",
      ],
      [
        "parfum-rabanne/parfum-femme-rabanne/fame/172682-fame-in-love-parfum-elixir-eau-de-parfum",
        "Rabanne Fame In Love Elixir | parfum w bottle",
      ],
      [
        "parfum-dolcegabbana/parfum-homme-dolcegabbana/k/1-k-by-dolcegabbana-eau-de-parfum",
        "Dolce Gabbana K | eau de parfum m bottle",
      ],
      [
        "parfum-valentino/parfum-femme-valentino/born-in-roma/1-born-in-roma-extradose-donna-parfum-pour-elle-floral-ambre",
        "Valentino Born In Roma Extradose Donna | parfum w bottle",
      ],
      [
        "parfum-oscar-de-la-renta/parfum-homme-oscar-de-la-renta/pour-lui/125193-pour-lui-eau-de-toilette-90-ml",
        "Oscar de la Renta pour Lui | eau de toilette m bottle",
      ],
      // The box holds Le Parfum, the bottle's address another perfume.
      [
        "parfum-jean-paul-gaultier/parfum-homme-jean-paul-gaultier/scandal-pour-homme/180908-scandal-pour-homme-coffret-eau-de-parfum-intense",
        "Jean Paul Gaultier Scandal pour Homme le Parfum Intense | eau de parfum m gift_set",
      ],
      [
        "parfum-jean-paul-gaultier/parfum-homme-jean-paul-gaultier/scandal-pour-homme/167675-scandal-pour-homme-intense-eau-de-parfum-intense",
        "Jean Paul Gaultier Scandal pour Homme Intense | eau de parfum m bottle",
      ],
      [
        "parfum-dior/parfum-femme-dior/j-adore/167441-j-adore-eau-de-parfum-pour-femme-notes-solaires-et-florales",
        "Dior Jadore | eau de parfum w bottle",
      ],
      [
        "parfum-etat-libre-d-orange/73224-noel-au-balcon-eau-de-parfum",
        "Etat Libre Dorange Noel Au Balcon | eau de parfum  bottle",
      ],
      [
        "parfum-etat-libre-d-orange/1-divin-enfant-eau-de-parfum",
        "Etat Libre Dorange Divin Enfant | eau de parfum  bottle",
      ],
      [
        "parfum-la-maison-de-la-vanille/les-absolus-d-orient/170192-vanille-patchouli-eau-de-parfum-la-maison-de-la-vanille",
        "La Maison de la Vanille Vanille Patchouli | eau de parfum  bottle",
      ],
      [
        "parfum-alyssa-ashley/parfum-mixte-alyssa-ashley/white-patchouli/132836-white-patchouli-eau-de-parfum-AA",
        "Alyssa Ashley White Patchouli | eau de parfum  bottle",
      ],
      [
        "parfum-police/parfum-homme-police/to-be/140415-to-be-super-pure-eau-de-toilette",
        "Police To Be Super Pure | eau de toilette  bottle",
      ],
      [
        "parfum-guerlain/parfum-homme-guerlain/boss/20-boss-number-one-eau-de-toilette-2",
        "Guerlain Boss Number One | eau de toilette m bottle",
      ],
    ]
  ) assertEquals(await named(path), expected, path);
});

Deno.test("Incenza: what is not one perfume is left out", async () => {
  for (
    const path of [
      "parfum-givenchy/parfum-femme-givenchy/irresistible-givenchy/132096-irresistible-givenchy-parfum-cheveux",
      "parfum-baija/delirium-floral/152823-delirium-floral-parfum-maison",
      "parfum-baija/ile-d-azur/156347-ile-d-azur-parfum-voiture",
      "parfum-tom-ford/collection-signature/ombre-leather/1-ombre-leather-huile-pour-le-corps-parfum",
      "parfum-granado/les-eaux-de-parfum/175769-malette-best-sellers-coffret-eau-de-parfum-format-decouverte",
      "parfum-creed/parfum-homme-creed/1-inspiration-homme-coffret-d-echantillons-eau-de-parfum",
      "parfum-moschino/1-toy-coffret-miniatures-eau-de-parfum-5x5-ml-noel-2026",
      "parfum-hermes/terre-d-hermes/1-terre-d-hermes",
      // A bottle and its refill at one price.
      "parfum-hermes/parfum-homme-hermes/terre-d-hermes-/67379-terre-d-hermes-eau-de-toilette-vaporisateur-30-ml-recharge-125-ml",
      // Several perfumes.
      "parfum-lt-piver/parfum-mixte-lt-piver/triple-etheree/172182-trio-historique-coffret-eau-de-cologne",
      "parfum-maison-margiela/147570-replica-coffret-eau-de-toilette",
      // No house in the address.
      "148117-wild-mint-lavandin-eau-de-parfum",
      "parfum-homme/1-blanc-eau-de-parfum",
    ]
  ) assertEquals(await named(path), "-", path);
});

Deno.test("Incenza: one page, every size with its price and stock", () => {
  const page = incenza.parsePage(sizes, sizesUrl);
  assertEquals([page.brand, page.family, page.moreUrls], [
    "Hermès",
    "Spice Route",
    [],
  ]);
  assertEquals(
    page.offers.map((o) => [o.sku, o.sizeMl, o.offerType, o.priceCents]),
    [
      ["29761", 30, "bottle", 5002],
      ["7042", 50, "bottle", 5673],
      ["7043", 100, "bottle", 7808],
      ["7044", 200, "bottle", 11590],
      ["15201", 125, "refill", 7808],
    ],
  );
  assertEquals(page.offers.every((o) => o.inStock), true);
  assertEquals(
    incenza.parsePage(sizes.replace("En stock", "Hors stock"), sizesUrl)
      .offers.map((o) => o.inStock),
    [false, true, true, true, true],
  );
});

Deno.test("Incenza: a set, its price today and what it holds", () => {
  const page = incenza.parsePage(set, setUrl);
  assertEquals(page.brand, "Chloé");
  assertEquals(page.offers, [{
    sku: "47066",
    gtin: null,
    sizeMl: 50,
    offerType: "gift_set",
    // Not the 109.10 € crossed out beside it.
    priceCents: 6873,
    inStock: true,
    contents:
      "L’Eau de Parfum Chloé Nomade pour Femme 50 ml + Le Lait pour le Corps Chloé Nomade pour Femme 100 ml",
  }]);
  assertEquals(
    incenza.parsePage(set.replace("contient :", "a tout :"), setUrl)
      .offers[0].contents,
    null,
  );
});

Deno.test("Incenza: several bottles at one price are no size", () => {
  const packed = sizes.replace(/125 ml/, "3 x 10 ml");
  assertEquals(
    incenza.parsePage(packed, sizesUrl).offers.map((o) => o.sizeMl),
    [30, 50, 100, 200],
  );
  const address = sizesUrl.replace(
    "eau-de-toilette",
    "recharge-eau-de-toilette",
  );
  assertEquals(
    incenza.parsePage(sizes, address).offers.every((o) =>
      o.offerType === "refill"
    ),
    true,
  );
});

Deno.test("Incenza: a page it does not understand is refused", () => {
  for (
    const [page, url] of [
      ["<html></html>", sizesUrl],
      // Another product's page.
      [sizes, setUrl],
      [sizes.replace(/56,73\s€/, "56,73 $"), sizesUrl],
      [sizes.replace(/56,73\s€/, ""), sizesUrl],
      // Outside what the page's own data says.
      [sizes.replace(/56,73\s€/, "156,73 €"), sizesUrl],
      [sizes.replace("En stock", "Bientôt"), sizesUrl],
      [sizes.replaceAll('"EUR"', '"GBP"'), sizesUrl],
      [sizes.replaceAll("product-variant__radio", "size"), sizesUrl],
    ]
  ) assertThrows(() => incenza.parsePage(page, url), PageNotUnderstood);
});
