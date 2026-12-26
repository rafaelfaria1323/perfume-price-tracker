import { SourcePaused } from "../fetcher.ts";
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
import {
  type Get,
  type ListedProduct,
  PageNotUnderstood,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://libertynicheboutique.com";

// Nothing in the shop's list says the concentration, and an extrait is another
// perfume. The page does; its "Perfumes & Colognes" does not say which.
const CONCENTRATIONS: Record<string, string> = {
  "Perfume Extracts": "Extrait de Parfum",
  "Eaux de Parfum": "Eau de Parfum",
  "Eaux de Toilette": "Eau de Toilette",
  "Eaux de Cologne": "Eau de Cologne",
};
// Without what it adds to the house's name.
const HOUSES: [string, string][] = [
  ["Initio Parfums Privés", "Initio"],
  ["Goldfield & Banks Australia", "Goldfield & Banks"],
  ["Kilian Paris", "Kilian"],
];
const houseOf = (text: string) =>
  HOUSES.reduce((name, [long, short]) => name.replace(long, short), text);

// "Unboxed" is the same bottle without its box: "sent unsealed, with its cap,
// never used".
const typeOf = (title: string): OfferType =>
  / - Unboxed$/i.test(title) ? "tester" : "bottle";

const productOf = (html: string): Json => {
  const [product] = structuredData(html).filter((d) =>
    d["@type"] === "ProductGroup"
  );
  if (!product) throw new PageNotUnderstood("no product");
  return product;
};

/** "Nishane Ani Extrait de Parfum tester"; null when the page does not say
 * its concentration, or contradicts itself. */
function nameOf(product: Json): string | null {
  const title = textOf(product.name);
  const concentration = CONCENTRATIONS[textOf(product.category)];
  const name = houseOf(title).replace(/ - (?:Sealed|Unboxed)$/i, "");
  const extrait = / Extrait(?: de Parfum)?$/i;
  if (!concentration) return null;
  if (
    !concentration.startsWith("Extrait") &&
    (extrait.test(name) || /\bextrait\b/i.test(textOf(product.description)))
  ) return null;
  const tester = typeOf(title) === "tester" ? " tester" : "";
  return `${name.replace(extrait, "")} ${concentration}${tester}`;
}

function parsePage(html: string, url: string) {
  const product = productOf(html);
  const offerType = typeOf(textOf(product.name));
  const offers = listOf(product.hasVariant).flatMap((variant) =>
    listOf(variant.offers).map((offer) => {
      const [address, sku] = textOf(offer.url).split("?variant=");
      if (address !== url || !/^\d+$/.test(sku ?? "")) {
        throw new PageNotUnderstood("another product, or no reference");
      }
      const size = textOf(variant.size).match(/^(\d+) ?ml$/i);
      // It can be bought; the shop orders it then.
      const preOrder = /\/(?:BackOrder|PreOrder)$/.test(
        textOf(offer.availability),
      );
      return {
        sku,
        gtin: gtinOf(variant.gtin),
        sizeMl: size && Number(size[1]),
        offerType,
        priceCents: centsOf(offer.price, offer.priceCurrency),
        inStock: preOrder || inStock(offer.availability),
        preOrder,
        contents: null,
      };
    })
  );
  if (offers.length === 0) throw new PageNotUnderstood("no price");
  const brand = isObject(product.brand) ? textOf(product.brand.name) : "";
  return { brand: houseOf(brand), offers, moreUrls: [] };
}

// Four products of the shop's own list at a time, and the page of each that can
// be bought: five requests at most, so that a run ends in time.
async function readList(get: Get, start: number) {
  const body = await get(
    `${origin}/products.json?limit=4&page=${start + 1}`,
  );
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products: ListedProduct[] = [];
  for (const { handle, variants } of listOf(listed)) {
    if (!listOf(variants).some((variant) => variant.available === true)) {
      continue;
    }
    const url = `${origin}/products/${textOf(handle)}`;
    try {
      const name = nameOf(productOf(await get(url)));
      if (name) products.push({ url, name });
    } catch (error) {
      // The others are still there, unless the shop refuses us.
      if (error instanceof SourcePaused) throw error;
      console.error(`${url}: ${error}`);
    }
  }
  return { products, next: listed.length ? start + 1 : null };
}

export const liberty: ShopAdapter = {
  id: "liberty",
  origin,
  readList,
  parsePage,
};
