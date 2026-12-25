// Reading what the shops publish for machines (schema.org and GS1 JSON-LD).
import { PageNotUnderstood, type ParsedOffer } from "./shops/adapter.ts";

export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const listOf = (value: unknown): Json[] =>
  (Array.isArray(value) ? value : [value]).filter(isObject);

export const textOf = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/** Every JSON-LD object of the page, those inside an @graph included. */
export function structuredData(html: string): Json[] {
  const found: Json[] = [];
  const blocks = html.matchAll(
    /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, block] of blocks) {
    try {
      for (const item of listOf(JSON.parse(block))) {
        found.push(item, ...listOf(item["@graph"]));
      }
    } catch {
      // A broken block is ignored; without a product the page is refused.
    }
  }
  return found;
}

/** Cents of a price in euros; anything else means the page changed. */
export function centsOf(price: unknown, currency: unknown): number {
  const amount = typeof price === "string" && price.trim() !== ""
    ? Number(price)
    : price;
  if (currency !== "EUR") throw new PageNotUnderstood(`currency ${currency}`);
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    throw new PageNotUnderstood(`price ${price}`);
  }
  return Math.round(amount * 100);
}

export const inStock = (availability: unknown): boolean =>
  /\/(InStock|LimitedAvailability|OnlineOnly)$/.test(textOf(availability));

/** A barcode as 13 digits (14 stay 14): shops drop the leading zero. */
export const gtinOf = (value: unknown): string | null =>
  /^\d{8,14}$/.test(textOf(value)) ? textOf(value).padStart(13, "0") : null;

/** The list of a set's items: "EDT 50 ml + Shower gel 200 ml". */
export function contentsOf(description: unknown): string | null {
  const text = textOf(description).replace(/<[^>]+>/g, " ").replace(
    /\s+/g,
    " ",
  );
  const items = text.match(/([^.:]*\d\s?ml(?:\s*\+\s*[^.+]*?\d+\s?ml)+)/i) ??
    text.match(
      /(?:inclui|cont[ée]m)\s+([^.]{0,250}?\d\s?ml\)?)(?![^.]{0,80}?\d\s?ml)/i,
    );
  return items ? items[1].trim() : null;
}

/** The contents only when one set is on the page: else, whose are they? */
export function withContents(
  offers: ParsedOffer[],
  description: unknown,
): ParsedOffer[] {
  if (offers.length !== 1 || offers[0].offerType !== "gift_set") return offers;
  return [{ ...offers[0], contents: contentsOf(description) }];
}
