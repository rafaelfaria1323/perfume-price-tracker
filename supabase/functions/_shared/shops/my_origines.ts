import { NotAllowed, PageGone } from "../fetcher.ts";
import { familyIn } from "../families.ts";
import { decodeEntities } from "../html.ts";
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
  type ListedProduct,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.my-origines.com";
const ST_LAURENT = /^yves st laurent$/i;

const CONCENTRATION =
  /(?<!\p{L})(?:eau\s+(?:de\s+)?(?:parfum|toilette|cologne)|extrait(?:\s+de\s+parfum)?|(?:le\s+)?parfum)(?!\p{L})/iu;
const FOR_HER =
  /(?<!\p{L})(?:mulher(?:es)?|feminin[oa]|femme|woman)(?!\p{L})/iu;
const FOR_HIM = /(?<!\p{L})(?:homem|homens|masculino|homme|man)(?!\p{L})/iu;
const SET =
  /^(?:conjunto|coffret|estojo|caixa|cracker)(?:\s+de\s+(?:presente|oferta))?\s+/i;
/** Where what else is in the box begins: "100 ml + Gel de banho", "30 ml e
 * Refil 200 ml". */
const AND_MORE = /\+|(?<=\dml|\d ml)\s+[e&]\s/i;
const isSet = (line: string) => SET.test(line) || AND_MORE.test(line);
// Many small ones, to try.
const SAMPLES = /descoberta|d[eé]couverte|miniaturas\b|\d\s*x\s*\d/i;
/** The bottle, not the perfume. */
const FORMAT =
  /\d+(?:[.,]\d+)?\s?ml|recarreg[aá]vel|rechargeable|roll-on|[eé]dition\s+limit[eé]e|(?:em\s+)?edi[cç][aã]o\s+limitada|collector|\bfrasco\b|\bpara\b|\bpour\b/gi;
const VERSIONS: Record<string, string> = {
  amadeirada: "Boisee",
  boisée: "Boisee",
  ambarina: "Ambree",
  floral: "Florale",
  florais: "Florale",
  florale: "Florale",
};
/** What it smells of. */
const SCENT =
  /(?<!\bvery )flora(?:l|is)|frutad|amadeirad|[aâ]mbar|especiad|picante|almiscarad|ch[iy]pre|gourmand|arom[aá]tic|boisée|\bnotas?\b|\bnotes\b/i;

/** The product in the words parseName() knows, from the two lines the shop
 * gives it: "Libre" and "Eau de Parfum Recarregável Feminino". */
export function listedName(
  brand: string,
  name: string,
  line: string,
): string | null {
  const set = isSet(line);
  if (set) name = name.replace(/\s+duo$/i, "");
  line = line.split(AND_MORE)[0];
  const concentration = line.match(CONCENTRATION);
  if (!concentration || SAMPLES.test(`${name} ${line}`)) return null;
  const before = line.slice(0, concentration.index).replace(SET, "")
    .replace(/^l['’]\s*$/i, "");
  const after = line.slice(concentration.index! + concentration[0].length);
  const unbottled = after.replace(FORMAT, " ");
  const words = unbottled.replace(FOR_HER, " ")
    .replace(FOR_HIM, " ").split(/[\s,-]+/).filter(Boolean);
  // Alone, a scent is another version: "Gentleman Boisée". "Poudrée", "Nerolia
  // Vetiver": a word or two that are no scent go on with the name too. Of a
  // longer text only the strength it begins with does.
  const version = words.length === 1 && VERSIONS[words[0].toLowerCase()];
  const named = version
    ? [version]
    : words.length <= 2 && !SCENT.test(words.join(" "))
    ? words
    : unbottled.match(/^\W*(intens[aeo]|absolue?)\b/i)?.slice(1) ?? [];
  const said = name.toLowerCase().split(/\s+/);
  return [
    brand.replace(ST_LAURENT, "Yves Saint Laurent"),
    name,
    before,
    concentration[0],
    ...named.map((word) => word.replace(/^intens[ao]$/i, "Intense"))
      .filter((word) => !said.includes(word.toLowerCase())),
    set ? "coffret" : "",
    FOR_HER.test(after) ? "para mulher" : "",
    FOR_HIM.test(after) ? "para homem" : "",
  ].filter(Boolean).join(" ").replace(/\s+/g, " ");
}

/** What the shop's own scripts are told of a product. */
function eventOf(html: string, attribute: string): Json | null {
  const written = html.match(new RegExp(`\\b${attribute}="([^"]+)"`))?.[1];
  try {
    const event = JSON.parse(
      decodeEntities((written ?? "").replaceAll("&quot;", '"')),
    );
    return isObject(event) && isObject(event.product) ? event.product : null;
  } catch {
    return null;
  }
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  const offer = listOf(product?.offers)[0];
  if (!product || !offer) throw new PageNotUnderstood("no product");
  if (textOf(offer.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(offer.url)}`);
  }
  const shown = textOf(product.sku);
  const price = centsOf(offer.price, offer.priceCurrency);
  const event = eventOf(html, "data-trk-variant");
  const brand = isObject(product.brand)
    ? decodeEntities(textOf(product.brand.name))
    : "";
  // One label for each size, or a single one that has no address.
  const labels = [
    ...html.matchAll(/<label\s[^>]*mo-custom-label[\s\S]*?<\/label>/g),
  ]
    .map(([label]) => label).filter((label) =>
      label.includes("mo-text-pricer")
    );
  const sizes = labels.map((label) =>
    sizeOf(label, labels.length === 1 ? shown : "")
  );
  const at = sizes.findIndex((size) => size.sku === shown);
  if (at < 0 || sizes[at].priceCents !== price) {
    throw new PageNotUnderstood("two prices for one size");
  }
  if (sizes.length === 1) {
    const [size] = sizes;
    const line = oneLine(
      html.match(/<h2\s+class="mo-heading-text"\s*>([^<]*)<\/h2>/)?.[1] ?? "",
    );
    size.inStock = inStock(offer.availability);
    if (size.offerType === "gift_set" || isSet(line)) {
      const bottle = line.split(AND_MORE)[0].match(/(?<![\d.,])(\d+)\s?ml\b/i);
      size.offerType = "gift_set";
      size.sizeMl = bottle ? Number(bottle[1]) : null;
      size.contents = line.replace(SET, "") || null;
    }
  }

  // The barcodes come in the order of the sizes; the size on show has its own,
  // which proves it.
  const barcodes = listOf(event?.eans).map((e) => gtinOf(e.ean));
  const own = gtinOf(event?.ean);
  const inOrder = own !== null && barcodes.length === sizes.length &&
    barcodes[at] === own;
  const offers = sizes.map((size, i) => ({
    ...size,
    gtin: inOrder ? barcodes[i] : i === at ? own : null,
  })).filter((size) => size.sizeMl !== null || size.offerType === "gift_set");
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return {
    brand: brand.replace(ST_LAURENT, "Yves Saint Laurent"),
    offers,
    moreUrls: [],
    ...familyIn(html, /família olfativa\s*:/i),
  };
}

/** The shop breaks its texts over lines. */
function oneLine(html: string): string {
  return decodeEntities(html).replace(/\s+/g, " ").trim();
}

function sizeOf(label: string, only: string): ParsedOffer {
  const sku = label.match(/[?&]pid=([0-9A-Z]+)"/)?.[1] ?? only;
  const [size, format] = [
    ...label.matchAll(/<p\s+class="mo-text-pricer"\s*>([^<]*)<\/p>/g),
  ].map(([, text]) => oneLine(text));
  const price = label.match(
    /<div\s+class="mo-text-price"\s*>\s*([\d.]+,\d\d)\s/,
  )
    ?.[1].replaceAll(".", "").replace(",", ".");
  if (!sku) throw new PageNotUnderstood("a size without a reference");
  const millilitres = size?.match(/^(\d+)\s?ml$/i)?.[1];
  return {
    sku,
    gtin: null,
    sizeMl: millilitres ? Number(millilitres) : null,
    offerType: /^(?:recarga|refil)\b/i.test(format ?? "")
      ? "refill"
      : /^(?:coffret|conjunto|estojo)\b/i.test(format ?? "")
      ? "gift_set"
      : "bottle",
    priceCents: centsOf(price, "EUR"),
    inStock: !/^<label[^>]*outofstock/.test(label),
    contents: null,
  };
}

// The shop shows no more than 36 pages of a list, 28 products each: by
// concentration almost all of them fit (docs/sources.md). `start` is the list,
// times 100, and its page.
const LISTS = [
  "perfume-feminino/eau-de-parfum",
  "perfume-feminino/eau-de-toilette",
  "perfume-feminino/eau-de-cologne",
  "perfume-masculino/eau-de-parfum",
  "perfume-masculino/eau-de-toilette",
  "perfume-masculino/eau-de-cologne",
  "perfume-masculino/extrait-de-parfum-masculino",
  "conjuntos-de-presente",
];

async function readList(get: Get, start: number) {
  const [at, page] = [Math.floor(start / 100), start % 100 || 1];
  const nextList = at + 1 < LISTS.length ? (at + 1) * 100 + 1 : null;
  let html: string;
  try {
    html = await get(
      `${origin}/pt/perfumes/${LISTS[at]}${page > 1 ? `?page=${page}` : ""}`,
    );
  } catch (error) {
    // This list is gone or moved; the others may still be there.
    const gone = error instanceof PageGone || error instanceof NotAllowed;
    if (!gone || nextList === null) throw error;
    console.error(`${LISTS[at]}, page ${page}: ${error}`);
    return { products: [], next: nextList };
  }
  const products = html.split(/(?=<article\s[^>]*\bmo-producttile\b)/).slice(1)
    .map(listed).filter((product) => product !== null);
  if (products.length === 0) throw new PageNotUnderstood("no products");
  const more = [...html.matchAll(/[?&;]page=(\d+)/g)]
    .some(([, other]) => Number(other) > page);
  return {
    products: products.flat(),
    next: more ? at * 100 + page + 1 : nextList,
  };
}

// The two digits after the brand's three say what it is: 13 and 14 for women, 17
// and 18 for men. Where another shop says it too, all 193 agree (2026-12-25).
// "Guess Seductive Red" is two perfumes, told apart only by this.
function forWhom(path: string, name: string): string {
  if (/ para (?:mulher|homem)$/.test(name)) return "";
  const kind = path.match(/-\w{3}(1[3478])\w{3}\.html$/)?.[1];
  return !kind ? "" : kind < "15" ? " para mulher" : " para homem";
}

/** Null: no product. Empty: one that is left out. */
function listed(tile: string): ListedProduct[] | null {
  // The product's own address: the link is to the size on show, which changes.
  const path = tile.match(/data-bv-redirect-url="(\/pt\/[^"?]+\.html)"/)?.[1];
  const event = eventOf(tile, "data-trk");
  const both = decodeEntities(
    tile.match(/<img[^>]*\salt="([^"]*)"/)?.[1] ?? "",
  );
  const kind = isObject(event?.category) ? event.category.level1 : null;
  if (!path || !event) return null;
  if (kind !== "PARFUMS") return [];
  // The picture's text has both lines whole; the event has the first alone.
  const first = textOf(event.name);
  if (!both.toLowerCase().startsWith(first.toLowerCase())) return [];
  const name = listedName(
    textOf(event.brand),
    first,
    both.slice(first.length).trim(),
  );
  return name ? [{ url: origin + path, name: name + forWhom(path, name) }] : [];
}

export const myOrigines: ShopAdapter = {
  id: "myorigines",
  origin,
  readList,
  parsePage,
};
