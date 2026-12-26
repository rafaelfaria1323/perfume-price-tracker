import { parseName } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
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

const origin = "https://www.cheprofumo.com";

// The shop writes "Eros Flame - TESTER (no cap) Eau de Parfum Uomo 100 ml", and
// "Cofanetto H24 Eau De Toilette 100ml + Crema 20ml Uomo" for a set.
const SIZES = /(?<![\d.,])(\d+)\s?ml\b/gi;
const CONCENTRATION =
  /\b(?:eau\s+(?:de\s+)?(?:parfum|toilette|cologne)|extrait\s+de\s+parfum|parfum|edp|edt|edc)\b/gi;
const NO_BOX = /\bno\s+scatol[ao]\b/i;
const NO_CAP = /\bno\s+cap\b/i;
const SET = /\bcofanetto\b|\bset\b|\bconfezione\b|\+/i;
/** What is said of the box, the cap or the bottle, not of the perfume. */
const REMARK =
  /\([^)]*(?:scatol|\bcap\b|\bpack\b|flacone|produzione)[^)]*\)|\bflacone\s+(?:nuovo|ricaricabile)\b|\bnuovo\s+flacone\b|\brechargeable\b|\braro\b/gi;
const REFILL = /\bricaric(?:a|he)\b|\brefill\b/i;
// Beside a new, full bottle these would be the cheapest for the wrong reason:
// samples, miniatures, old bottles, part-used ones, damaged boxes.
const NOT_LIKE_THE_OTHERS =
  /campioncin|miniatur|\bvintage\b|flacone\s+vecchio|\bpien[oa]\s+al\b|danneggiat|\d\s*x\s*\d/i;
export const NOT_PERFUME =
  /\b(?:corpo|lozione|crema|deodorante|doccia|bagnoschiuma|bagnodoccia|dopobarba|ambiente|candela|sapone|capelli|int[eé]rieur|lait\s+corporel|teint\s+idole|cushion)\b/i;
// Between two concentrations: neither would be true.
const UNKNOWN_CONCENTRATION = /\bparfum\s+de\s+toilette\b/i;

export interface ReadTitle {
  /** In the words parseName() knows. */
  name: string;
  sizeMl: number;
  /** What a set holds, or that a bottle has no cap. */
  contents: string | null;
}

/** Null when it is not a new, full bottle or a set with one. */
export function readTitle(brand: string, title: string): ReadTitle | null {
  if (NOT_LIKE_THE_OTHERS.test(title) || UNKNOWN_CONCENTRATION.test(title)) {
    return null;
  }
  const set = SET.test(title);
  if (!set && NOT_PERFUME.test(title)) return null;

  // A set's name ends with its bottle: what follows is the rest of it.
  const bottle = set ? title.match(/^.*?\d\s?ml\b/i)?.[0] ?? "" : title;
  const sizes = new Set([...bottle.matchAll(SIZES)].map(([, ml]) => +ml));
  const name = bottle.replace(SIZES, " ").replace(REMARK, " ")
    .replace(/\b(?:tester|cofanetto|set|confezione)\b/gi, " ");
  const concentration = [...name.matchAll(CONCENTRATION)].at(-1);
  if (sizes.size !== 1 || !concentration) return null;

  // For whom it is comes after the concentration, a set's at the very end:
  // "Uomo" and "Donna" before it are the perfume's own name.
  const split = concentration.index + concentration[0].length;
  const [before, after] = [name.slice(0, split), name.slice(split)];
  // "Gioia Intense Eau de Parfum Intense" says it twice.
  const said = before.toLowerCase().split(/\s+/);
  const rest = after.split(/\s+/).filter((word) =>
    !/^(?:uomo|donna|unisex|adulto)$/i.test(word) &&
    !said.includes(word.toLowerCase())
  );
  const forWhom = `${after} ${title.slice(bottle.length)}`;
  const type = set
    ? "coffret"
    // It names itself; that its box is missing matters less.
    : REFILL.test(title)
    ? ""
    : /\btester\b/i.test(title) || NO_BOX.test(title)
    ? "tester"
    : "";
  const words = [
    brand,
    before,
    ...rest,
    type,
    /\buomo\b/i.test(forWhom)
      ? "para homem"
      : /\bdonna\b/i.test(forWhom)
      ? "para mulher"
      : "",
  ];
  return {
    name: words.join(" ").replace(/\s+/g, " ").trim(),
    sizeMl: [...sizes][0],
    contents: set
      ? title.slice(title.search(CONCENTRATION))
        .replace(/(?:\s+(?:uomo|donna|unisex|adulto|set|confezione))+$/i, "")
      : NO_CAP.test(title)
      ? "no cap"
      : null,
  };
}

/** The product page. Every size and type is a product of its own. */
function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  const offers = listOf(product?.offers);
  if (!product || offers.length === 0) {
    throw new PageNotUnderstood("no product");
  }
  if (textOf(product.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  if (offers.length > 1) throw new PageNotUnderstood("several products");
  const [offer] = offers;
  const sku = textOf(offer.url).match(/[?&]variant=(\d+)$/)?.[1];
  if (!sku) throw new PageNotUnderstood("a product without a reference");

  const title = textOf(product.name);
  // The house writes itself Bvlgari, and so do the other shops.
  const brand = textOf(product.brand).replace(/^bulgari$/i, "BVLGARI");
  const read = readTitle(brand, title);
  const perfume = read && parseName(read.name);
  if (!perfume) throw new PageNotUnderstood(`not a new perfume: ${title}`);
  return {
    brand,
    offers: [{
      sku,
      gtin: gtinOf(product.gtin13),
      sizeMl: read.sizeMl,
      offerType: perfume.offerType,
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: read.contents,
    }],
    moreUrls: [],
  };
}

// The shop's own list, 250 products a page: it names the brand, which its
// sitemap leaves out, and says what is in stock.
async function readList(get: Get, start: number) {
  const body = await get(
    `${origin}/products.json?limit=250&page=${start + 1}`,
  );
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products = listOf(listed).flatMap((product) => {
    const variants = listOf(product.variants);
    const handle = textOf(product.handle);
    // Several under one name are several perfumes: one page, one name.
    if (variants.length !== 1 || variants[0].available !== true || !handle) {
      return [];
    }
    // A few have no type: their title decides.
    if (!/^(?:profum|set regalo|$)/i.test(textOf(product.product_type))) {
      return [];
    }
    const read = readTitle(textOf(product.vendor), textOf(product.title));
    return read
      ? [{ url: `${origin}/products/${handle}`, name: read.name }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const cheProfumo: ShopAdapter = {
  id: "cheprofumo",
  origin,
  readList,
  parsePage,
};
