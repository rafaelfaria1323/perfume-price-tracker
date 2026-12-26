import type { OfferType, ShopId } from "../types.ts";

export interface ParsedOffer {
  sku: string;
  gtin: string | null;
  sizeMl: number | null;
  offerType: OfferType;
  priceCents: number;
  inStock: boolean;
  /** It can be bought, and the shop orders it then: weeks to arrive. */
  preOrder?: boolean;
  /** What a gift set holds, when the page says it without ambiguity. */
  contents: string | null;
}

export interface ParsedPage {
  brand: string;
  offers: ParsedOffer[];
  /** Addresses of the sizes this page does not show. */
  moreUrls: string[];
  /** Its scent family (families.ts), when the page tells it. */
  family?: string;
}

/** A product of a shop's list. */
export interface ListedProduct {
  url: string;
  /** What the list calls it, where the address does not say enough. */
  name?: string;
  /** Its scent family (families.ts), when the list tells it. */
  family?: string;
}

export type Get = (url: string) => Promise<string>;

export interface ShopAdapter {
  id: ShopId;
  origin: string;
  /** The products of the shop's public list from `start` on, and where to go
   * on: null at the end. Few requests: a run has 90 seconds. */
  readList(
    get: Get,
    start: number,
  ): Promise<{ products: ListedProduct[]; next: number | null }>;
  /** Throws PageNotUnderstood rather than guess. */
  parsePage(body: string, url: string): ParsedPage;
}

export class PageNotUnderstood extends Error {
  override name = "PageNotUnderstood";
}
