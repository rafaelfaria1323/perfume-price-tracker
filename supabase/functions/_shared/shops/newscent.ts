import { offerTypeOf, parseName, squash } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  type Json,
  listOf,
  structuredData,
  textOf,
} from "../structured_data.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.newscent.pt";

// The shop writes "DIOR POISON ET" and "DAVIDOFF COOL WATER NIGHT DIVE H  ET",
// or "Givenchy Eau Torride Woman Eau de Toilette 100ml (Original)".
const SHORT: [RegExp, string][] = [
  [/(?<=\s)EP\b/gi, "Eau de Parfum"],
  [/(?<=\s)ET\b/gi, "Eau de Toilette"],
  [/\(Original\)|\bnon rech\b/gi, " "],
  [/^JPG\b/i, "Jean Paul Gaultier"],
  [/^JLO\b/i, "Jennifer Lopez"],
  [/^Yves Sant\b/i, "Yves Saint"],
];
const CONCENTRATION = String
  .raw`(?:Eau\s+(?:de|du)\s|EDP\b|EDT\b|EDC\b|Extrait\b|Parfum\b)`;
const FOR_WHOM = new RegExp(
  String
    .raw`(?<!\b(?:for|pour|by|the|a))\s+(?:H|Homem|Homen|Man|Men|Woman|Women)(?=\s+${CONCENTRATION})`,
  "i",
);
// Beside a new, full bottle these would be the cheapest for the wrong reason.
const NOT_LIKE_THE_OTHERS =
  /danificad|embalagem\s+antiga|\d\s*x\s*\d|\bamostra|\bminiatura/i;
const SIZE = /(?<![\d.,])(\d+)\s?ml\b/i;
/** "50 ml", and nothing added to it. */
const ONLY_A_SIZE = /^(\d+)\s?ml$/i;

/** What parseName() understands; null when it is not a new, full perfume. */
export function readTitle(
  house: string,
  title: string,
  tags: string[],
): string | null {
  if (NOT_LIKE_THE_OTHERS.test(title)) return null;
  const set = title.includes("+") || /\bcoff(?:ret)?\b/i.test(title);
  let name = SHORT.reduce(
    (text, [short, long]) => text.replace(short, long),
    // A set's name ends where the rest of what it holds begins.
    set ? title.split("+")[0].replace(/\bcoff(?:ret)?\b/i, " ") : title,
  ).replace(/\s+/g, " ").trim();
  const told = name.match(FOR_WHOM);
  // "Bvlgari Man" is the perfume's name; "Chevignon H" is Chevignon, for him.
  if (
    told && (/^\s+h$/i.test(told[0]) ||
      squash(name.slice(0, told.index)) !== squash(house))
  ) {
    name = name.replace(FOR_WHOM, "");
  }
  const [her, him] = [tags.includes("Senhoras"), tags.includes("Homens")];
  name += set ? " coffret" : "";
  name += her === him ? "" : her ? " para mulher" : " para homem";
  return parseName(name) ? name : null;
}

const tagsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf) : [];

/** The sizes of a page that has several: the shop's own list, by reference. */
function variantsOf(html: string): Map<string, Json> {
  const [, block] = html.match(
    /<script type="application\/json">\s*(\[\s*\{\s*"id"[\s\S]*?)<\/script>/,
  ) ?? [];
  try {
    return new Map(
      listOf(JSON.parse(block ?? "[]")).map((v) => [String(v.id), v]),
    );
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  if (!product) throw new PageNotUnderstood("no product");
  if (textOf(product.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  const title = textOf(product.name);
  const brand = isObject(product.brand) ? textOf(product.brand.name) : "";
  const name = readTitle(brand, title, []);
  if (!name) throw new PageNotUnderstood(`not a new perfume: ${title}`);
  const offerType = offerTypeOf(name);
  const variants = variantsOf(html);
  const listed = listOf(product.offers);
  const offers = listed.flatMap((offer) => {
    const sku = textOf(offer.url).match(/[?&]variant=(\d+)$/)?.[1];
    if (!sku) throw new PageNotUnderstood("a product without a reference");
    const variant = variants.get(sku);
    const size = textOf(variant?.title).match(ONLY_A_SIZE) ??
      (listed.length === 1 ? title.match(SIZE) : null);
    // Some are a set or another thing under the perfume's name.
    if (!size) return [];
    return [{
      sku,
      gtin: gtinOf(textOf(variant?.barcode)) ??
        gtinOf(String(offer.gtin13 ?? offer.sku ?? "")),
      sizeMl: Number(size[1]),
      offerType,
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: offerType === "gift_set" && title.includes("+") ? title : null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return { brand, offers, moreUrls: [] };
}

// The shop's own list, 250 products a page: 4 pages.
async function readList(get: Get, start: number) {
  const body = await get(`${origin}/products.json?limit=250&page=${start + 1}`);
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products = listOf(listed).flatMap((product) => {
    const title = textOf(product.title);
    const sold = listOf(product.variants).some((variant) =>
      variant.available === true &&
      (ONLY_A_SIZE.test(textOf(variant.title)) || SIZE.test(title))
    );
    const name = sold &&
      readTitle(textOf(product.vendor), title, tagsOf(product.tags));
    return name
      ? [{ url: `${origin}/products/${textOf(product.handle)}`, name }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const newscent: ShopAdapter = {
  id: "newscent",
  origin,
  readList,
  parsePage,
};
