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
import type { OfferType } from "../types.ts";
import { type Get, PageNotUnderstood, type ShopAdapter } from "./adapter.ts";

// The German shop: the English one translates the names too ("Wisent" is
// "European bison" there).
const origin = "https://www.scentamor.de";

// Without what other shops leave out of the house's name.
const HOUSES: Record<string, string> = {
  "Initio Parfums": "Initio",
  "Meo Fusciuni Parfums": "Meo Fusciuni",
  "Houbigant Paris": "Houbigant",
  "Czech Speake": "Czech & Speake",
  // parseName() drops the word.
  "Aura Perfume": "Aura",
};

// The page files extraits under "Eau de Parfum" too. Only the first line of the
// shop's text says it: "Mind Games BLOCKADE Extrait de Parfum".
const CONCENTRATION =
  /(?<!\p{L})(?:eau de (?:parfum|toilette|cologne)|extrait(?: de parfum)?|parfum)(?!\p{L})/giu;
const concentrationsIn = (text: string) =>
  new Set(
    [...text.matchAll(CONCENTRATION)].map(([found]) =>
      /^extrait/i.test(found) ? "extrait de parfum" : found.toLowerCase()
    ),
  );
const WRITTEN: Record<string, string> = {
  "eau de parfum": "Eau de Parfum",
  "eau de toilette": "Eau de Toilette",
  "eau de cologne": "Eau de Cologne",
  "extrait de parfum": "Extrait de Parfum",
  "parfum": "Parfum",
};
const SEVERAL_SMALL = /\b(?:set|kit|coffret)\b/i;
/** After the concentration, another perfume: "Eau de Parfum Extrême". */
const VERSION = /parfum (extrême|intense|nectar)$/i;
/** A bottle with two small ones: "MENTOR Extrait de Parfum Set". */
const SET = /parfum set$/i;
// Another perfume than "Peau de Cuir", with the same words.
const SAME_WORDS = "Cuir de Peau";

function firstLine(html: string): string {
  for (const line of html.split(/<\/(?:h\d|p|div|li)>|<br\s*\/?>/i)) {
    const text = decodeEntities(line.replace(/<[^>]+>/g, "")).replace(
      /\s+/g,
      " ",
    ).trim();
    if (text) return text;
  }
  return "";
}

/** "100 ml", "Refill 150 ml EdP"; null for a sample ("Abfüllung 2,5 ml"), a set
 * ("5 x 8,5 ml") and whatever else the shop may think of. */
function sizeOf(
  label: string,
): { sizeMl: number; offerType: OfferType } | null {
  const [, before, size, after] = label.replace(/\s+/g, " ").trim().match(
    /^(refill |reisegröße )?(\d+) ?ml((?: (?:edp|extrait|refill|roller|transparent))*)$/i,
  ) ?? [];
  if (!size || Number(size) < 10) return null;
  const refill = /refill/i.test(`${before} ${after}`);
  return { sizeMl: Number(size), offerType: refill ? "refill" : "bottle" };
}

/** "Mind Games Blockade Extrait de Parfum"; null when the shop does not say the
 * concentration, or says two: further down, many an eau de parfum is an
 * extrait. */
function nameOf(product: Json): string | null {
  const title = decodeEntities(textOf(product.title));
  const text = textOf(product.body_html);
  const line = firstLine(text);
  const [concentration, another] = concentrationsIn(line);
  const agrees = [...concentrationsIn(title)].every((c) => c === concentration);
  if (
    !concentration || another || !agrees || SEVERAL_SMALL.test(title) ||
    title === SAME_WORDS ||
    (concentration !== "extrait de parfum" &&
      /(?<!\bkein\s+)\bextrait\s+de\s+parfum\b/i.test(decodeEntities(text)))
  ) return null;
  const vendor = decodeEntities(textOf(product.vendor));
  const name = title.replace(CONCENTRATION, " ")
    // Whoever made it: "The Musc by Calice Becker".
    .replace(vendor === "Essential Parfums" ? / by .+$/i : "", "")
    .replace(/ Fragrance$/i, "").replace(/[\s-]+EX$/, "")
    .replace(/exklusif/i, "Exclusif");
  return [
    HOUSES[vendor] ?? vendor,
    name,
    line.match(VERSION)?.[1] ?? "",
    WRITTEN[concentration],
    SET.test(line) ? "coffret" : "",
  ].join(" ").replace(/\s+/g, " ").trim();
}

function parsePage(html: string, url: string) {
  const product = structuredData(html).find((d) =>
    d["@type"] === "ProductGroup"
  );
  if (!product) throw new PageNotUnderstood("no product");
  const title = `${textOf(product.name)} - `;
  // Here the text comes without its tags.
  const set = SET.test(textOf(product.description).split("\n")[0].trim());
  const offers = listOf(product.hasVariant).flatMap((variant) => {
    const [offer] = listOf(variant.offers);
    const [address, sku] = textOf(offer?.url).split("?variant=");
    if (address !== url || !/^\d+$/.test(sku ?? "")) {
      throw new PageNotUnderstood("another product, or no reference");
    }
    const name = textOf(variant.name);
    const size = name.startsWith(title) && sizeOf(name.slice(title.length));
    return size
      ? [{
        sku,
        gtin: gtinOf(variant.gtin),
        ...size,
        ...(set ? { offerType: "gift_set" as const } : {}),
        priceCents: centsOf(offer.price, offer.priceCurrency),
        inStock: inStock(offer.availability),
        contents: null,
      }]
      : [];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  const vendor = isObject(product.brand) ? textOf(product.brand.name) : "";
  return { brand: HOUSES[vendor] ?? vendor, offers, moreUrls: [] };
}

// The shop's own list, 250 products a page, candles and samples included.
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
    const sold = listOf(product.variants)
      .filter((variant) => variant.available === true)
      .map((variant) => sizeOf(textOf(variant.title)))
      .find((size) => size !== null);
    const handle = textOf(product.handle);
    const name = sold && handle && nameOf(product);
    return name
      ? [{
        url: `${origin}/products/${handle}`,
        name: sold.offerType === "refill" ? `${name} refill` : name,
      }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const scentamor: ShopAdapter = {
  id: "scentamor",
  origin,
  readList,
  parsePage,
};
