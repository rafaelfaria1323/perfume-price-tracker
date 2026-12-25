import { offerTypeOf } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  type Json,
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

export const primor: ShopAdapter = {
  id: "primor",
  origin: "https://pt.primor.eu",

  async readList(get) {
    const xml = await get(
      "https://pt.primor.eu/media/sitemap_pt_product_product.xml",
    );
    const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)]
      .map(([, url]) => url.replaceAll("&amp;", "&"));
    return { urls, next: null };
  },

  parsePage(body, url) {
    const data = structuredData(body);
    const product = data.find((d) => d["@type"] === "Product");
    const listed = listOf(product?.offers);
    if (!product || listed.length === 0) {
      throw new PageNotUnderstood("no product");
    }
    const sizes = variants(data);
    const offerType = offerTypeOf(
      `${textOf(product.name)} ${new URL(url).pathname}`,
    );
    const offers = listed.map((offer) => {
      const sku = textOf(offer.sku);
      if (!sku) throw new PageNotUnderstood("an offer without a reference");
      return {
        sku,
        gtin: gtinOf(sizes.get(sku)?.["gs1:gtin"]),
        sizeMl: millilitres(sizes.get(sku)),
        offerType,
        priceCents: centsOf(offer.price, offer.priceCurrency),
        inStock: inStock(offer.availability),
        contents: null,
      };
    });
    return {
      brand: isObject(product.brand)
        ? textOf(product.brand.name)
        : textOf(product.brand),
      offers: withContents(offers, product.description),
      moreUrls: [],
    };
  },
};
