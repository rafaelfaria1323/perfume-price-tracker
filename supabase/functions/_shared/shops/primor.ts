import { offerTypeOf } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  type Json,
  jsonAt,
  listOf,
  structuredData,
  textOf,
  withContents,
} from "../structured_data.ts";
import { PageNotUnderstood, type ShopAdapter } from "./adapter.ts";

/** SKU -> the GS1 description of that size (barcode and volume). */
function variants(data: Json[]): Map<string, Json> {
  const bySku = new Map<string, Json>();
  for (const product of data.filter((d) => d["@type"] === "gs1:Product")) {
    for (const variant of listOf(product["gs1:hasVariant"])) {
      const sku = textOf(variant["@id"]).split("#variant-")[1];
      if (sku) bySku.set(sku, variant);
    }
  }
  return bySku;
}

function millilitres(variant: Json | undefined): number | null {
  const content = variant?.["gs1:netContent"];
  if (!isObject(content) || content["gs1:unitCode"] !== "MLT") return null;
  const value = Number(content["gs1:value"]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** What the shop writes where a size has no price. */
const NO_PRICE = new Set([9998, 9999]);

/** SKU -> the size selector's button: only its label tells a refill. */
function selector(
  html: string,
  product: string,
): Map<string, { label: string; offer: Json }> {
  const bySku = new Map<string, { label: string; offer: Json }>();
  // The page has one for each product it recommends, too.
  const starts = html.matchAll(
    /initConfigurableOptions\(\s*'(\d+)',\s*(?=\{)/g,
  );
  const start = [...starts].find(([, id]) => id === product);
  if (!start) return bySku;
  const options = jsonAt(html, start.index + start[0].length);
  if (!isObject(options) || !isObject(options.attributes)) return bySku;
  const euros = textOf(options.currencyFormat).includes("€");
  for (const attribute of listOf(Object.values(options.attributes))) {
    for (const button of listOf(attribute.options)) {
      const sku = Array.isArray(button.skus) ? textOf(button.skus[0]) : "";
      if (!sku) continue;
      const stock = isObject(button.availability) && button.availability[sku];
      bySku.set(sku, {
        label: textOf(button.label),
        offer: {
          sku,
          price: button.price,
          priceCurrency: euros ? "EUR" : textOf(options.currencyFormat),
          availability: `https://schema.org/${
            stock ? "InStock" : "OutOfStock"
          }`,
        },
      });
    }
  }
  return bySku;
}

export const primor: ShopAdapter = {
  id: "primor",
  origin: "https://pt.primor.eu",

  async readList(get) {
    const xml = await get(
      "https://pt.primor.eu/media/sitemap_pt_product_product.xml",
    );
    const products = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)]
      .map(([, url]) => ({ url: url.replaceAll("&amp;", "&") }));
    return { products, next: null };
  },

  parsePage(body, url) {
    const data = structuredData(body);
    const product = data.find((d) => d["@type"] === "Product");
    const described = data.find((d) => d["@type"] === "gs1:Product");
    const number = new URL(url).pathname.match(/-(\d+)\.html$/)?.[1] ?? "";
    const theirs = textOf(described?.["@id"]).match(/-(\d+)\.html/)?.[1];
    if (theirs && theirs !== number) {
      throw new PageNotUnderstood(`the page of ${theirs}`);
    }
    const choices = selector(body, number);
    // Some pages have no Product: their prices are only in the size selector.
    const listed = product
      ? listOf(product.offers)
      : [...choices.values()].map((choice) => choice.offer);
    if (listed.length === 0) throw new PageNotUnderstood("no product");

    const sizes = variants(data);
    const name = textOf(product?.name) ||
      textOf(described?.["gs1:productName"]);
    const named = offerTypeOf(`${name} ${new URL(url).pathname}`);
    const offers = listed.filter((offer) => !NO_PRICE.has(Number(offer.price)))
      .map((offer) => {
        // A page with a single item gives no reference: its number is one.
        const sku = textOf(offer.sku) || (listed.length === 1 ? number : "");
        if (!sku) throw new PageNotUnderstood("an offer without a reference");
        const label = choices.get(sku)?.label ?? "";
        const offerType = named === "bottle" ? offerTypeOf(label) : named;
        return {
          sku,
          gtin: gtinOf(
            (sizes.get(sku) ?? (listed.length === 1 ? described : undefined))
              ?.["gs1:gtin"],
          ),
          // The shop adds up what is in a set; its label starts with the bottle.
          sizeMl: offerType === "gift_set"
            ? Number(label.match(/(\d+)\s?ml/i)?.[1]) || null
            : millilitres(sizes.get(sku)),
          offerType,
          priceCents: centsOf(offer.price, offer.priceCurrency),
          inStock: inStock(offer.availability),
          contents: offerType === "gift_set" && label.includes("+")
            ? label
            : null,
        };
      });
    const brand = product?.brand ?? described?.["gs1:brand"];
    return {
      brand: isObject(brand)
        ? textOf(brand.name) || textOf(brand["gs1:brandName"])
        : textOf(brand),
      offers: withContents(offers, product?.description),
      moreUrls: [],
    };
  },
};
