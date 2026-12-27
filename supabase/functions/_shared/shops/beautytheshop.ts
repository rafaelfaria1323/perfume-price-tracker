import {
  centsOf,
  gtinOf,
  inStock,
  listOf,
  structuredData,
  textOf,
} from "../structured_data.ts";
import { familyOf } from "../families.ts";
import { offerTypeOf, slugOf } from "../naming.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.beautytheshop.com";
const SITEMAP = `${origin}/sitemap_pt.xml`;

// A bottle of 7.5 ml or less is a sample, and so is one of several small ones.
const OTHER_THINGS =
  /(?<![a-z0-9])(?:discovery|travel|miniatures?|samples?|advent|candles?|hair|roll-on|layering-kit|special-edition-set|\d+x[\d-]+ml|(?:\d-)?\d-?ml)(?![a-z0-9])/;
const SET = /-(?:gift-set|set-\d+-pieces)$/;
const EDITION =
  /-(?:(?:limited|collector|holiday|\d+th-anniversary)-edition(?:-\d+)?|summer-\d{4})(?=-|$)/;

// Houses the other shops call by another name.
const HOUSES: [RegExp, string][] = [
  [/^kilian-paris(?![a-z])/, "Kilian"],
  [/^goutal-paris(?![a-z])/, "Goutal"],
  [/^houbigants?(?:-paris)?(?![a-z])/, "Houbigant"],
  [/^memo(?:-paris)?(?![a-z])/, "Memo Paris"],
  [/^(?:ramon-)?monegal(?![a-z])/, "Ramon Monegal"],
  [/^beaufort(?:-london)?(?![a-z])/, "Beaufort London"],
  [/^thameen(?:-london)?(?![a-z])/, "Thameen London"],
  [/^andy-tauer(?![a-z])/, "Tauer Perfumes"],
  [/^electimuss?(?![a-z])/, "Electimuss"],
];
const WRITTEN: [RegExp, string][] = [
  [/eau-de-parfun|eua-de-parfum/, "eau-de-parfum"],
  [
    /perfume-extract|exrait-de-parfum|extrait-de-parum|extrait-parfum/,
    "extrait-de-parfum",
  ],
  // Of one strength, said in more words.
  [/(eau-de-parfum)-concentree/, "$1"],
  // All its eaux de parfum are "Intense" elsewhere.
  [
    /^(simone-andreoli-.*?)(?:-intense)?-eau-de-parfum(?:-intense)?/,
    "$1-intense-eau-de-parfum",
  ],
  [/^(maison-margiela)-(?!replica-)/, "$1-replica-"],
  // His and hers have one name: only the sizes known to be of one.
  [/^(jean-paul-gaultier-scandal)-(?=le-parfum-.*-100ml)/, "$1-pour-homme-"],
  [
    /^(jean-paul-gaultier-scandal-(?:absolu-(?!.*homme).*-50ml|(?:elixir|intense)-(?!.*homme).*-80ml)|carolina-herrera-ch-eau-de-toilette.*)/,
    "$1-para-mulher",
  ],
  [/^goldfield-and-banks-australia-/, "goldfield-and-banks-"],
  [/^perris-montecarlo-/, "perris-monte-carlo-"],
  [/^quelques-fleurs-/, "houbigant-quelques-fleurs-"],
  [/^(roja-.*)-essence-de-parfum/, "$1-eau-de-parfum"],
  [/^(?=love-in-white-|royal-water-|tabarome-)/, "creed-"],
  [/^(?=juniper-sling-)/, "penhaligon-s-"],
  [/^(kilian-her-majesty)-by-kilian/, "$1"],
  [/-la-chasse-papillons-/, "-la-chasse-aux-papillons-"],
  [/^(acqua-di-parma)-holiday-\d+/, "$1"],
  [/-dubay-/, "-dubai-"],
  [/-tradegy-/, "-tragedy-"],
  [/-torquoise-/, "-turquoise-"],
  [/-cofee-/, "-coffee-"],
  [/-vainille-/, "-vanille-"],
];

/** "memo-odeon-eau-de-parfum-spray-75ml-10" is the 75 ml of Memo Paris'
 * Odeon: the last number tells nothing. */
function nameOf(slug: string): string | null {
  const words = slug.replace(/-?\d+$/, "");
  if (OTHER_THINGS.test(words)) return null;
  const set = SET.test(words);
  const name = [
    ...HOUSES.map(([theirs, ours]) => [theirs, slugOf(ours)] as const),
    ...WRITTEN,
  ].reduce(
    (text, [theirs, ours]) => text.replace(theirs, ours),
    words.replace(SET, "").replace(EDITION, ""),
  );
  return (set ? `${name}-coffret` : name).replaceAll("-", " ");
}

/** One sitemap has every product, of all kinds. */
async function readList(get: Get, _start: number) {
  const xml = await get(SITEMAP);
  // The shop files under "women" what is for everybody: not read.
  const addresses = xml.matchAll(
    /<loc>(https:\/\/www\.beautytheshop\.com\/pt\/perfume\/(?:(?!fragancias-da-casa\/)[a-z-]+\/)?([a-z0-9-]+\d))<\/loc>/g,
  );
  const products = [...addresses].flatMap(([, url, slug]) => {
    const name = nameOf(slug);
    return name ? [{ url, name }] : [];
  });
  if (products.length === 0) throw new PageNotUnderstood("no products");
  return { products, next: null };
}

/** A set's description is a list, one thing a line, or else prose. */
function contentsOf(description: unknown): string | null {
  const lines = textOf(description).split(/\s*\n\s*/).filter(Boolean);
  return lines.length > 1 && lines.every((line) => line.length <= 100)
    ? lines.join(" + ")
    : null;
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((item) =>
    item["@type"] === "Product"
  );
  if (!product) throw new PageNotUnderstood("no product");
  if (textOf(product.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  const name = textOf(product.name);
  const [offer] = listOf(product.offers);
  const ml = name.match(/(?<![\d.,x])(\d+) ?ml(?![a-z])/i)?.[1];
  const set = SET.test(slugOf(name));
  if (!offer || (!ml && !set)) throw new PageNotUnderstood("no size or price");
  const sku = String(product.sku ?? "");
  if (!sku) throw new PageNotUnderstood("no number");
  const house = textOf(listOf(product.brand)[0]?.name);
  const family = familyOf(
    listOf(product.additionalProperty)
      .filter((property) => property.name === "Perfil Olfativo")
      .map((property) => textOf(property.value)).join(" "),
  );
  return {
    brand: HOUSES.find(([theirs]) => theirs.test(slugOf(house)))?.[1] ?? house,
    offers: [{
      sku,
      gtin: gtinOf(product.gtin13),
      sizeMl: Number(ml) || null,
      offerType: set ? "gift_set" : offerTypeOf(name),
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: set ? contentsOf(product.description) : null,
    }],
    moreUrls: [],
    ...(family ? { family } : {}),
  };
}

export const beautytheshop: ShopAdapter = {
  id: "beautytheshop",
  origin,
  readList,
  parsePage,
};
