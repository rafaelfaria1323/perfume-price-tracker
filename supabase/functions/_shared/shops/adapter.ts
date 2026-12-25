import type { OfferType, ShopId } from "../types.ts";

export interface ParsedOffer {
  sku: string;
  gtin: string | null;
  sizeMl: number | null;
  offerType: OfferType;
  priceCents: number;
  inStock: boolean;
  /** What a gift set holds, when the page says it without ambiguity. */
  contents: string | null;
}

export interface ParsedPage {
  brand: string;
  offers: ParsedOffer[];
  /** Addresses of the sizes this page does not show. */
  moreUrls: string[];
}

export interface ShopAdapter {
  id: ShopId;
  origin: string;
  /** The shop's public product list, or the index of its lists. */
  sitemap: string;
  /** Throws PageNotUnderstood rather than guess. */
  parsePage(body: string, url: string): ParsedPage;
}

export class PageNotUnderstood extends Error {
  override name = "PageNotUnderstood";
}
