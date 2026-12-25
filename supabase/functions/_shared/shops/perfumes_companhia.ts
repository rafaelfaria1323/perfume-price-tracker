import { offerTypeOf } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  listOf,
  structuredData,
  textOf,
  withContents,
} from "../structured_data.ts";
import type { OfferType } from "../types.ts";
import {
  PageNotUnderstood,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.perfumesecompanhia.pt";

function millilitres(label: string): number | null {
  const size = label.match(/^\s*(\d+)\s*ml\s*$/i);
  return size && Number(size[1]) > 0 ? Number(size[1]) : null;
}

/** The product page: one size with its price, and buttons for the others. */
function parseHtml(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  const offer = listOf(product?.offers)[0];
  if (!product || !offer) throw new PageNotUnderstood("no product");
  const sku = textOf(product.sku);
  if (!sku) throw new PageNotUnderstood("a product without a reference");

  let sizeMl: number | null = null;
  let among: OfferType = "bottle";
  const moreUrls = new Set<string>();
  // Refills have their own row of size buttons, under a wrapper that says so.
  const rows = html.split(/(?=<div class="pc-product-size-wrapper)/).slice(1);
  for (const row of rows) {
    const refills = /^<div class="[^"]*\brecarga\b/.test(row);
    for (const [button] of row.matchAll(/<button[^>]*js-product-size[^>]*>/g)) {
      if (/class="[^"]*\bselected\b/.test(button)) {
        sizeMl = millilitres(
          button.match(/data-attr-value="([^"]*)"/)?.[1] ?? "",
        );
        if (refills) among = "refill";
      } else {
        const other = button.match(/data-url="?([^"\s>]+)/)?.[1].replaceAll(
          "&amp;",
          "&",
        );
        if (other?.startsWith(`${origin}/`)) moreUrls.add(other);
      }
    }
  }
  const named = offerTypeOf(`${textOf(product.name)} ${new URL(url).pathname}`);
  return {
    brand: isObject(product.brand)
      ? textOf(product.brand.name)
      : textOf(product.brand),
    offers: withContents([{
      sku,
      gtin: gtinOf(product.gtin13),
      sizeMl,
      offerType: named === "bottle" ? among : named,
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: null,
    }], product.description),
    moreUrls: [...moreUrls],
  };
}

/** What a size button answers. */
function parseSize(body: string): ParsedPage {
  let product: unknown;
  try {
    product = JSON.parse(body).product;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!isObject(product) || !textOf(product.id)) {
    throw new PageNotUnderstood("no product");
  }
  const price = isObject(product.price) ? product.price.sales : null;
  if (!isObject(price)) throw new PageNotUnderstood("no price");
  const size = listOf(product.variationAttributes).find((a) =>
    a.id === "capacidade"
  );
  return {
    brand: textOf(product.brand),
    offers: [{
      sku: textOf(product.id),
      gtin: gtinOf(product.ean),
      sizeMl: millilitres(textOf(size?.displayValue)),
      offerType: offerTypeOf(
        `${textOf(product.productName)} ${
          textOf(product.selectedProductUrl).split("?")[0]
        } ` +
          textOf(product.productFormat),
      ),
      priceCents: centsOf(price.value, price.currency),
      inStock: product.available === true && product.readyToOrder === true,
      contents: null,
    }],
    moreUrls: [],
  };
}

export const perfumesCompanhia: ShopAdapter = {
  id: "pc",
  origin,
  sitemap: `${origin}/sitemap_index.xml`,
  parsePage: (body, url) =>
    body.trimStart().startsWith("{") ? parseSize(body) : parseHtml(body, url),
};
