import { familyIn } from "../families.ts";
import { PageGone } from "../fetcher.ts";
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
import type { OfferType } from "../types.ts";
import { type Get, PageNotUnderstood, type ShopAdapter } from "./adapter.ts";

const origin = "https://parfumgroup.de";

// As the other shops write the house, and without its collections' names.
const HOUSES: [RegExp, string][] = [
  [/^By Kilian\b/, "Kilian"],
  // Of the house itself, though the shop says DKNY.
  [/^Donna Karan DKNY (?=Cashmere)/, "Donna Karan "],
  [/^Donna Karan DKNY\b/, "DKNY"],
  [/^Jo Malone London\b/, "Jo Malone"],
  [/^Maison Francis Kurkdjian Paris\b/, "Maison Francis Kurkdjian"],
  [/^Xerjoff Casamorati(?: 1888)?\b/, "Casamorati"],
  [/^Xerjoff (?:1861|Vibe)\b/, "Xerjoff"],
];
const houseOf = (text: string) =>
  HOUSES.reduce((name, [long, short]) => name.replace(long, short), text);

/** In the words parseName() knows. */
const written = (title: string) =>
  houseOf(title.replaceAll("`", "'"))
    .replace(/(?<!Eau de )Cologne Intense$/, "Eau de Cologne Intense")
    .replace(/Pure Perfume$/, "Pure Parfum")
    // The shop's word for a stronger one, which its name says already.
    .replace(/((?:Le Parfum|Elixir|Absolu)(?: Eau de)? Parfum) Intense$/, "$1")
    // The same perfume in its new bottle.
    .replace(/ (?:New|Neue) Vision\b/i, "");

const HIS = /\b(?:homme|uomo|men|man|him)\b/i;
const HERS = /\b(?:femme|donna|women|woman|her|elle|lady)\b/i;

// The shop's "Parfum" holds these too, and sets of several perfumes, which are
// sold under none of them.
const NOT_A_PERFUME =
  /duftkerze|diffus|raumspray|räucher|körperspray|haarparfum|parfumöl|perfume gel|duftspray|(?:body|perfume) mist|gesichtspflege|geschenkset|miniature/i;
/** Too small to stand beside the others, or an old version. */
const LEFT_OUT = /\bsample\b|\balte v|^\d(?:[.,]\d+)? ?ml/i;
// Not "Hugo Woman", which it sells too, with the same words.
const SAME_WORDS = "Hugo Boss Woman Eau de Parfum";

/** One size of a product, as its label says it: "150 ml / Nachfüllpackung",
 * "Set 100 ml + 75 ml Duschgel". Null for a sample, a miniature, an old
 * version ("Alte Vision"), several bottles at one price, soap by weight. */
export function sizeOf(label: string): {
  sizeMl: number;
  offerType: OfferType;
  contents: string | null;
} | null {
  const text = label.replace(/Â?\u00ad/g, "").replace(/\s+/g, " ").trim();
  const [, size] = text.match(/^(?:set )?(?:ed[pt] )?(\d+) ?ml(?![a-z])/i) ??
    [];
  if (
    !size || Number(size) < 10 || LEFT_OUT.test(text) ||
    / x ?\d+$/i.test(text)
  ) {
    return null;
  }
  const set = /^set\b|\+/i.test(text);
  return {
    sizeMl: Number(size),
    offerType: set
      ? "gift_set"
      : /nachfüll?(?:packung|ung)/i.test(text)
      ? "refill"
      : "bottle",
    contents: set ? text.replace(/^set /i, "") : null,
  };
}

const TYPE_WORDS = { bottle: "", refill: "refill", gift_set: "coffret" };

function parsePage(html: string, url: string) {
  const product = structuredData(html).find((d) =>
    d["@type"] === "Product" && listOf(d.offers).length > 0
  );
  if (!product) throw new PageNotUnderstood("no product");
  const offers = listOf(product.offers).flatMap((offer) => {
    const [address, sku] = textOf(offer.url).split("?variant=");
    if (origin + address !== url || !/^\d+$/.test(sku ?? "")) {
      throw new PageNotUnderstood("another product, or no reference");
    }
    const size = sizeOf(textOf(offer.name));
    const sold = inStock(offer.availability);
    // Sold out, some have a price of 0.
    if (!size || (!sold && offer.price === 0)) return [];
    return [{
      sku,
      gtin: gtinOf(offer.gtin13),
      ...size,
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: sold,
    }];
  });
  if (offers.length === 0) {
    const unread = listOf(product.offers).some((offer) =>
      inStock(offer.availability) && !LEFT_OUT.test(textOf(offer.name))
    );
    if (unread) throw new PageNotUnderstood("no size");
    // Sold out: what was saved before is not for sale any more.
    throw new PageGone(url);
  }
  const brand = isObject(product.brand) ? textOf(product.brand.name) : "";
  // Two of its houses have a house of their own inside.
  const [inner] =
    houseOf(textOf(product.name)).match(/^(?:DKNY|Casamorati)\b/) ??
      [];
  return { brand: inner ?? houseOf(brand), offers, moreUrls: [] };
}

/** "Rabanne Fame Eau de Parfum para mulher". */
function nameOf(product: Json): string | null {
  const title = textOf(product.title);
  if (
    title === SAME_WORDS ||
    NOT_A_PERFUME.test(`${textOf(product.product_type)} ${title}`)
  ) return null;
  const sold = listOf(product.variants)
    .filter((variant) => variant.available === true)
    .flatMap((variant) => sizeOf(textOf(variant.title))?.offerType ?? []);
  const type = (["bottle", "refill", "gift_set"] as const).find((t) =>
    sold.includes(t)
  );
  if (!type) return null;
  const name = written(title);
  const tags = Array.isArray(product.tags) ? product.tags : [];
  const [him, her, both] = ["Herrendüfte", "Damendüfte", "Unisexdüfte"]
    .map((tag) => tags.includes(tag));
  // It tags a few wrong: "Pour Femme" for him.
  const forWhom = both || him === her || (him ? HERS : HIS).test(name)
    ? ""
    : him
    ? "para homem"
    : "para mulher";
  return `${name} ${TYPE_WORDS[type]} ${forWhom}`.replace(/\s+/g, " ").trim();
}

// With its colon: it is also the heading of a text about the scent.
const FAMILY = /Duft(?:richtung|familie)[\s|]*:/;

// The shop's own list of its perfumes, 250 a page, only what is in stock.
async function readList(get: Get, start: number) {
  const body = await get(
    `${origin}/collections/parfum/products.json?limit=250&page=${start + 1}`,
  );
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products = listOf(listed).flatMap((product) => {
    const handle = textOf(product.handle);
    const name = handle && nameOf(product);
    return name
      ? [{
        url: `${origin}/products/${handle}`,
        name,
        ...familyIn(textOf(product.body_html), FAMILY),
      }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const parfumgroup: ShopAdapter = {
  id: "parfumgroup",
  origin,
  readList,
  parsePage,
};
