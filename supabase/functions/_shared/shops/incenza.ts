import { centsOf, listOf, structuredData, textOf } from "../structured_data.ts";
import { familyIn } from "../families.ts";
import { decodeEntities } from "../html.ts";
import { slugOf } from "../naming.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.incenza.com";
const SITEMAPS = [
  `${origin}/1_fr_0_sitemap.xml`,
  `${origin}/1_fr_1_sitemap.xml`,
];

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g");

const OTHER_THINGS = word(
  "savons?|laits?|deodorant|gel|douche|gommage|huile|creme|baume|lotion|bougies?|diffuseur|(?<!la-)maison|" +
    "voiture|interieur|ambiance|solide|cheveux|(?<!a-)corps(?!-cuivre)|brume|lessive|talc|poudre-(?:de|pour|parfumee)|mains|bain|" +
    "apres-rasage|roll-on|stylo|roller-pearl|parfum-de-toilette|linge|oreiller|textile|bijou|(?<!divin-)enfants?|d-echantillons|layering-kit|accessoire|trousse|vanity",
);
const SMALL_SET = word("miniatures?|decouverte|malette|\\d+-?x-?\\d+(?:-ml)?");
// A bottle and its refill at one price, or several perfumes.
const TOGETHER =
  /\d-ml-recharge-\d+-ml|^(?:.*-)?trio-.*coffret|play-(?:duo|trio)|^replica-coffret/;
const SET = word("coffret");
const REFILL = word("recharge");
// After the strength: the bottle, the year, the number of the address.
const NOT_THE_NAME = word(
  "flacon-recharge|recharge|vaporisateur-de-sac|vaporisateur|format-(?:voyage|nomade)|rechargeable|vapo|" +
    "de-voyage|(?:non-)?ressourcable(?:-voyage)?|exclu-web|(?:\\d{4}-)?noel(?:-\\d{4})?(?!-au-balcon)|edition-limitee|tres-grand-format|(?:\\d+-(?:et-)?)?\\d+-ml",
);
// What else a set holds, or its occasion, is told last: "Éclat" there is
// still the perfume's name.
const HOLDS =
  /-(?:\d+-?ml|et|gel|bougie|fete|trio|duo|rouge|maquillage|saintvalentin)(?:-.*)?$/;
const STRENGTH =
  /(?<![a-z0-9])(?:eau-de-(?:parfum|toilette|cologne)|edp|edt|extrait(?:-de-parfum)?|parfum|cologne)(?:-intense)?(?![a-z])/g;

// What an address says of the scent after the strength is no name, at these
// houses: "Gentleman Society Ambrée" of Givenchy is one.
const SCENT =
  /^((?:dior|kenzo|mugler|prada|valentino)-.*?)-(?:notes-.*|(?:floral|floralea?|florale|fougere|gourmande|boisee)(?:-(?:ambre|ambree|boisee|musquee))*)$/;
const WRITTEN: [RegExp, string][] = [
  // The box holds Le Parfum; the bottle of this name says "intense" twice.
  [
    /^(jean-paul-gaultier-scandal-pour-homme)-(eau-de-parfum-intense)$/,
    "$1-le-parfum-$2",
  ],
  [/^(dior-j-adore-eau-de-parfum)-pour-femme/, "$1"],
  [/^(la-maison-de-la-vanille-.*)-la-maison-de-la-vanille$/, "$1"],
  [/-(?:aa|vca)$/, ""],
  // Its eau de parfum, in a box of perfume.
  [/^(frederic-malle-portrait-of-a-lady)--?parfum/, "$1-eau-de-parfum"],
  [/-eaude-/, "-eau-de-"],
  [/^(dolce-gabbana-[kq])-by-dolce-?gabbana/, "$1"],
  [/^dolce-gabbana-dolcegabbana-/, "dolce-gabbana-"],
  [/^(creed-.*eau-de-parfum)-(?:75|pour)$/, "$1"],
  [/^(rabanne-.*)-parfum-elixir(?:-eau-de-parfum)?$/, "$1-elixir-parfum"],
  [/^(.*elixir)-(?:de-parfum|parfum-elixir)$/, "$1-parfum"],
];
// Filed under one of the two, and for everybody elsewhere.
const FOR_ALL =
  /^(?:etat-libre-d-orange-yes-i-do|police-to-be-super-pure|roger-gallet-jean-marie-farina|carven-paris-(?:mandalay|angkor))-/;

const HOUSES: Record<string, string> = {
  "rogergallet": "roger-gallet",
  "dolcegabbana": "dolce-gabbana",
  "zadigvoltaire": "zadig-voltaire",
  "viktorrolf": "viktor-rolf",
  "lt-piver": "l-t-piver",
  "born-to-stand-out": "borntostandout",
  "parfums-scherrer": "scherrer",
  "mixte-atkinsons": "atkinsons",
  "thoo": "the-house-of-oud",
  "alexandre-j": "alexandre-j",
};

/** ".../parfum-creed/parfum-homme-creed/aventus/170991-absolu-aventus-eau-de-
 * parfum": the house, for whom, a line of its own and the name. */
function nameOf(path: string): string | null {
  const folders = path.split("/");
  const slug = folders.pop()!.replace(/^\d+-/, "").toLowerCase();
  const [, house] = folders[0]?.match(/^parfum-(.+)$/) ?? [];
  if (
    !house || /^(?:femme|homme|mixte|rare|enfant|pour-les-enfants)$/.test(house)
  ) return null;
  if (TOGETHER.test(slug)) return null;
  const set = slug.search(SET) >= 0;
  let name = slug.replace(SET, "-");
  if (name.search(SMALL_SET) >= 0) return null;
  if (set) {
    const strength = [...name.matchAll(STRENGTH)].at(-1);
    if (!strength) return null;
    const end = strength.index + strength[0].length;
    name = name.slice(0, end) + name.slice(end).replace(HOLDS, "");
  }
  if (name.search(OTHER_THINGS) >= 0) return null;
  const refill = slug.search(REFILL) >= 0;
  name = slugOf(
    name.replace(NOT_THE_NAME, "-").replace(/-+/g, "-")
      .replace(
        /(eau-de-(?:parfum|toilette|cologne)(?:-intense)?|parfum)-(?:20\d\d|\d)$/,
        "$1",
      ),
  );
  name = WRITTEN.reduce(
    (text, [theirs, ours]) => text.replace(theirs, ours),
    `${HOUSES[house] ?? house}-${name}`,
  );
  // "Pour Lui" is a name at Oscar de la Renta.
  const said = name.match(/(?<!renta)-pour-(elle|lui)(?![a-z])/)?.[1];
  name = (said ? name.replace(`-pour-${said}`, "") : name).replace(SCENT, "$1");
  const filed = folders.map((f) => f.match(/^parfum-(femme|homme)-/)?.[1])
    .find(Boolean);
  const whom = FOR_ALL.test(name)
    ? ""
    // Its set for him is filed under "Eros pour Femme".
    : /^versace-eros-(?!.*femme)/.test(name) || said === "lui"
    ? "para homem"
    : said === "elle"
    ? "para mulher"
    : { femme: "para mulher", homme: "para homem" }[filed ?? ""] ?? "";
  return [
    name.replaceAll("-", " "),
    set ? "coffret" : refill ? "refill" : "",
    whom,
  ].filter(Boolean).join(" ");
}

async function readList(get: Get, start: number) {
  const xml = await get(SITEMAPS[start]);
  const products = [
    ...xml.matchAll(
      /<loc><!\[CDATA\[(https:\/\/www\.incenza\.com\/parfums\/([A-Za-z0-9/-]+)\.html)\]\]><\/loc>/g,
    ),
  ].flatMap(([, url, path]) => {
    const name = nameOf(path);
    return name ? [{ url, name }] : [];
  });
  if (products.length === 0) throw new PageNotUnderstood("no products");
  return { products, next: start + 1 < SITEMAPS.length ? start + 1 : null };
}
/** The number that begins an address's last part, of the page's product. */
const numberOf = (url: string) =>
  url.match(/\/(\d+)-[^/]*\.html(?:#.*)?$/)?.[1];

const textIn = (html: string, pattern: RegExp): string =>
  decodeEntities((html.match(pattern)?.[1] ?? "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();

/** "Ce coffret contient :" and a list, one line for each thing. */
function contentsOf(html: string): string | null {
  const [, list] = html.match(
    /product__description[^>]*>(?:(?!<\/div>)[^])*?contient\s*:?\s*(?:<\/?[a-z]+>\s*)*?<ul>([^]*?)<\/ul>/,
  ) ?? [];
  const items = [...(list ?? "").matchAll(/<li>([^]*?)<\/li>/g)]
    .map(([item]) => textIn(item, /([^]*)/));
  return items.length > 0 && items.every(Boolean) ? items.join(" + ") : null;
}

/** One page has every size, each with its own price. */
function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((item) =>
    item["@type"] === "Product"
  );
  if (!product) throw new PageNotUnderstood("no product");
  if (!numberOf(url) || numberOf(textOf(product.url)) !== numberOf(url)) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  const [all] = listOf(product.offers);
  const [low, high] = [all?.lowPrice, all?.highPrice]
    .map((price) => centsOf(price, all?.priceCurrency));
  const address = url.slice(url.lastIndexOf("/"));
  const set = address.search(SET) >= 0;

  const offers = html.split(/<div class="product-variant__radio form-check"/)
    .slice(1).flatMap((size): ParsedOffer[] => {
      const sku = size.match(/<input[^>]*? value="(\d+)"/)?.[1];
      const kind = slugOf(textIn(size, /class="group_name">([^<]*)</));
      const label = textIn(size, /class="form-check-label[^>]*>([^<]*)</);
      const price = textIn(size, /class="current-price[^>]*>([^<]*)</);
      const stock = textIn(size, /class="product__availability-text">([^<]*)</);
      if (!sku || !/^(?:En stock|Hors stock)$/.test(stock)) {
        throw new PageNotUnderstood(`a size: "${label}", "${stock}"`);
      }
      const amount = price.match(/^([\d ]+),(\d\d) €$/);
      const cents = centsOf(
        amount && `${amount[1].replaceAll(" ", "")}.${amount[2]}`,
        "EUR",
      );
      // A cent apart: they round it twice.
      if (cents < low - 1 || cents > high + 1) {
        throw new PageNotUnderstood(`${price}, not ${low} to ${high}`);
      }
      const inSet = set || kind.search(SET) >= 0;
      // "3 x 10 ml" is no size of one bottle.
      const ml = label.match(/^(\d+) ?ml$/i)?.[1];
      if (!inSet && (!ml || kind.search(OTHER_THINGS) >= 0)) return [];
      return [{
        sku,
        // Their number is a barcode only at times, and of one size.
        gtin: null,
        sizeMl: Number(ml) || null,
        offerType: inSet
          ? "gift_set"
          : `${kind} ${address}`.search(REFILL) >= 0
          ? "refill"
          : /testeur/.test(kind)
          ? "tester"
          : "bottle",
        priceCents: cents,
        inStock: stock === "En stock",
        contents: null,
      }];
    });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  if (offers.length === 1 && offers[0].offerType === "gift_set") {
    offers[0].contents = contentsOf(html);
  }
  return {
    brand: textOf(listOf(product.brand)[0]?.name),
    offers,
    moreUrls: [],
    ...familyIn(html, /\|\s*Famille olfactive\s*(?=\|)/),
  };
}

export const incenza: ShopAdapter = {
  id: "incenza",
  origin,
  readList,
  parsePage,
};
