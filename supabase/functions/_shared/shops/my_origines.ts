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
const SET = /^(?:conjunto|coffret|estojo)(?:\s+de\s+(?:presente|oferta))?\s+/i;
// Many small ones, to try.
const SAMPLES = /descoberta|d[eé]couverte|miniaturas\b|\d\s*x\s*\d/i;
/** The bottle, not the perfume. */
const FORMAT =
  /\d+(?:[.,]\d+)?\s?ml|recarreg[aá]vel|rechargeable|roll-on|[eé]dition\s+limit[eé]e|(?:em\s+)?edi[cç][aã]o\s+limitada|collector|\bfrasco\b|\bpara\b|\bpour\b/gi;
const VERSIONS: Record<string, string> = {
  amadeirada: "Boisee",
  boisée: "Boisee",
  ambarina: "Ambree",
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
  const set = SET.test(line);
  // A set goes on with what else it holds.
  line = line.split("+")[0];
  const concentration = line.match(CONCENTRATION);
  if (!concentration || SAMPLES.test(`${name} ${line}`)) return null;
  const before = line.slice(0, concentration.index).replace(SET, "")
    .replace(/^l['’]\s*$/i, "");
  const after = line.slice(concentration.index! + concentration[0].length);
  const words = after.replace(FORMAT, " ").replace(FOR_HER, " ")
    .replace(FOR_HIM, " ").split(/[\s,-]+/).filter(Boolean);
  // Alone it is not the scent but another version: "Gentleman Boisée".
  if (words.length === 1) {
    words[0] = VERSIONS[words[0].toLowerCase()] ?? words[0];
  }
  // "Poudrée", "Nerolia Vetiver": a word or two that are not a scent go on
  // with the name. Of a longer text only its strength does.
  const named = words.length <= 2 && !SCENT.test(words.join(" "))
    ? words
    : words.filter((word) => /^(?:intens[aeo]|absolue?)$/i.test(word));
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
  const page = (offers: ParsedOffer[]) => ({
    brand: brand.replace(ST_LAURENT, "Yves Saint Laurent"),
    offers,
    moreUrls: [],
  });

  const labels = [
    ...html.matchAll(/<label\s[^>]*variation-option[\s\S]*?<\/label>/g),
  ].map(([label]) => label);
  if (labels.length === 0) {
    const line = oneLine(
      html.match(/<h2\s+class="mo-heading-text"\s*>([^<]*)<\/h2>/)?.[1] ?? "",
    );
    const size = line.split("+")[0].match(/(?<![\d.,])(\d+)\s?ml\b/i);
    const set = SET.test(line);
    if (!shown || !size) throw new PageNotUnderstood("no size");
    return page([{
      sku: shown,
      gtin: gtinOf(event?.ean),
      sizeMl: Number(size[1]),
      offerType: set
        ? "gift_set"
        : /\brecarga\b/i.test(line)
        ? "refill"
        : "bottle",
      priceCents: price,
      inStock: inStock(offer.availability),
      contents: set ? line.replace(SET, "") : null,
    }]);
  }

  // The barcodes come in the order of the sizes; the size on show has its own,
  // which proves it.
  const sizes = labels.map(sizeOf);
  const at = sizes.findIndex((size) => size.sku === shown);
  if (at < 0 || sizes[at].priceCents !== price) {
    throw new PageNotUnderstood("two prices for one size");
  }
  const barcodes = listOf(event?.eans).map((e) => gtinOf(e.ean));
  const own = gtinOf(event?.ean);
  const inOrder = own !== null && barcodes.length === sizes.length &&
    barcodes[at] === own;
  const offers = sizes.map((size, i) => ({
    ...size,
    gtin: inOrder ? barcodes[i] : i === at ? own : null,
  })).filter((size) => size.sizeMl !== null);
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return page(offers);
}

/** The shop breaks its texts over lines. */
function oneLine(html: string): string {
  return decodeEntities(html).replace(/\s+/g, " ").trim();
}

function sizeOf(label: string): ParsedOffer {
  const sku = label.match(/[?&]pid=([0-9A-Z]+)"/)?.[1];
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
    offerType: /^recarga/i.test(format ?? "") ? "refill" : "bottle",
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
  const html = await get(
    `${origin}/pt/perfumes/${LISTS[at]}${page > 1 ? `?page=${page}` : ""}`,
  );
  const products = html.split(/(?=<article\s[^>]*\bmo-producttile\b)/).slice(1)
    .flatMap(listed);
  if (products.length === 0) throw new PageNotUnderstood("no products");
  const more = [...html.matchAll(/[?&;]page=(\d+)/g)]
    .some(([, other]) => Number(other) > page);
  const next = more
    ? at * 100 + page + 1
    : at + 1 < LISTS.length
    ? (at + 1) * 100 + 1
    : null;
  return { products, next };
}

// The two digits after the brand's three say what it is: 13 and 14 for women, 17
// and 18 for men. Where another shop says it too, all 193 agree (2026-12-25).
// "Guess Seductive Red" is two perfumes, told apart only by this.
function forWhom(path: string, name: string): string {
  if (/ para (?:mulher|homem)$/.test(name)) return "";
  const kind = path.match(/-\w{3}(1[3478])\w{3}\.html$/)?.[1];
  return !kind ? "" : kind < "15" ? " para mulher" : " para homem";
}

function listed(tile: string): ListedProduct[] {
  // The product's own address: the link is to the size on show, which changes.
  const path = tile.match(/data-bv-redirect-url="(\/pt\/[^"?]+\.html)"/)?.[1];
  const event = eventOf(tile, "data-trk");
  const both = decodeEntities(
    tile.match(/<img[^>]*\salt="([^"]*)"/)?.[1] ?? "",
  );
  const kind = isObject(event?.category) ? event.category.level1 : null;
  if (!path || !event || kind !== "PARFUMS") return [];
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
