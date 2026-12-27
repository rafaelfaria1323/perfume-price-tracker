export type ShopId =
  | "primor"
  | "pc"
  | "cheprofumo"
  | "myorigines"
  | "acque"
  | "liberty"
  | "scentamor"
  | "parfumgroup"
  | "parfumdreams"
  | "newscent"
  | "arabicparfums"
  | "douglas"
  | "druni"
  | "easycosmetic"
  | "tendance"
  | "beautytheshop"
  | "incenza"
  | "perfumesclub"
  | "almacen";

export type OfferType = "bottle" | "tester" | "gift_set" | "refill";

export type Gender = "" | "m" | "w";

export type Concentration =
  | "eau de parfum"
  | "eau de toilette"
  | "eau de cologne"
  | "parfum"
  | "elixir";

/** What a product's address in a shop's list says about it. */
export interface ParsedName {
  /** Brand and name as written, without type, concentration or gender. */
  title: string;
  /** The same for one perfume whatever the shop, type or word order. */
  matchKey: string;
  /** For him, for her, or not said. */
  gender: Gender;
  concentration: Concentration;
  offerType: OfferType;
}
