import { offerTypeOf, parseName } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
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

const origin = "https://arabicparfums.com";
// Its other 20,000 products are mostly samples of 3 to 10 ml.
const FULL_BOTTLES = "/collections/frasco-original/products.json";

// The shop writes "Khamrah LATTAFA 100ml": the house after the name.
const SIZES = /(?<![\d.,])(\d+)\s?ml\b/gi;
const EXTRAIT = /\bextra(?:it|cto)(?:\s+de\s+(?:parfum|perfume))?(?!\w)/gi;
const CONCENTRATION = new RegExp(
  String.raw`${EXTRAIT.source}|\beau\s+de\s+(?:parfum|toilette|cologne)\b`,
  "gi",
);
const NOT_LIKE_THE_OTHERS = /\bmuestra\b|\+\s*(?:deo|\d)|\bset\b|\bpack\b/i;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "Khamrah" and the house as other shops write it; null when the name tells
 * another house than the shop does. */
function apart(vendor: string, written: string): [string, string] | null {
  const title = written.replace(/\bARD AL ZAFARAN\b/i, "ARD AL ZAAFARAN")
    .replace(/\bClub de Nuit Intense Men\b/i, "Club de Nuit Intense Man");
  const words = vendor.split(/\s+/).filter(Boolean);
  // "MILESTONE PERFUMES" is only "MILESTONE" in the name.
  for (let n = words.length; n > 0; n--) {
    const house = escaped(words.slice(0, n).join(" "));
    const found = new RegExp(
      `(?<!\\p{L})${house}( prestige)?(?: london| budapest| elite)?(?!\\p{L})`,
      "iu",
    );
    const match = title.match(found);
    if (!match) continue;
    return [
      `${vendor}${match[1] ?? ""}`.replace(/^by kilian$/i, "Kilian"),
      title.replace(found, " "),
    ];
  }
  return null;
}

/** The one concentration a text tells, if it does. */
function concentrationIn(text: string): string | null {
  const told = new Set(
    [...text.matchAll(CONCENTRATION)].map(([found]) =>
      /^extra/i.test(found) ? "Extrait de Parfum" : found
    ).map((found) => found.toLowerCase().replace(/\s+/g, " ")),
  );
  return told.size === 1 ? [...told][0] : null;
}

/** The description, without the perfumes it says this one resembles. */
const ownText = (html: string) =>
  html.split(/<[^>]+>|\n/).filter((line) => !/recuerda|inspirad/i.test(line))
    .join("\n");

/** The only size its name tells. */
function sizeOf(title: string): number | null {
  const sizes = [...title.matchAll(SIZES)];
  return sizes.length === 1 && !NOT_LIKE_THE_OTHERS.test(title)
    ? Number(sizes[0][1])
    : null;
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  const [offer, another] = listOf(product?.offers);
  if (!product || !offer) throw new PageNotUnderstood("no product");
  if (another) throw new PageNotUnderstood("several products");
  const [address, sku] = textOf(offer.url).split("?variant=");
  if (address !== url || !/^\d+$/.test(sku ?? "")) {
    throw new PageNotUnderstood("another product, or no reference");
  }
  const title = textOf(product.name);
  const sizeMl = sizeOf(title);
  if (!sizeMl) throw new PageNotUnderstood(`not a full bottle: ${title}`);
  const vendor = isObject(product.brand) ? textOf(product.brand.name) : "";
  return {
    brand: apart(vendor, title)?.[0] ?? vendor,
    offers: [{
      sku,
      gtin: gtinOf(product.mpn),
      sizeMl,
      offerType: offerTypeOf(title),
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: null,
    }],
    moreUrls: [],
  };
}

// The shop's own list of full bottles, 250 products a page: some 18 pages.
async function readList(get: Get, start: number) {
  const body = await get(
    `${origin}${FULL_BOTTLES}?limit=250&page=${start + 1}`,
  );
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products = listOf(listed).flatMap((product) => {
    const title = textOf(product.title);
    const variants = listOf(product.variants);
    const split = apart(textOf(product.vendor), title);
    // Several under one name are several perfumes: one page, one name.
    if (
      !split || !sizeOf(title) || variants.length !== 1 ||
      variants[0].available !== true
    ) return [];
    // An extrait is another perfume: one that nothing calls either is left out.
    const concentration = concentrationIn(title) ??
      concentrationIn(textOf(product.product_type)) ??
      concentrationIn(ownText(textOf(product.body_html)));
    if (!concentration) return [];
    const tags = Array.isArray(product.tags) ? product.tags : [];
    const [her, him] = [
      tags.includes("Femme Parfums"),
      tags.includes("Homme Parfums"),
    ].map((said) => said && !tags.some((tag) => /^unisex/i.test(textOf(tag))));
    const [house, rest] = split;
    const name = [
      house,
      rest.replace(CONCENTRATION, " ").replace(SIZES, " ").replace(
        /\brecargable\b/i,
        " ",
      ),
      concentration,
      her === him ? "" : her ? "para mulher" : "para homem",
    ].join(" ").replace(/\s+/g, " ").trim();
    return parseName(name)
      ? [{ url: `${origin}/products/${textOf(product.handle)}`, name }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const arabicParfums: ShopAdapter = {
  id: "arabicparfums",
  origin,
  readList,
  parsePage,
};
