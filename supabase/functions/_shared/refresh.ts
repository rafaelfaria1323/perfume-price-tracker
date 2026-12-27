// What happens when a perfume is opened, every morning for the followed ones,
// and once a week for each shop's list.
import { NotAllowed, PageGone, type Source, SourcePaused } from "./fetcher.ts";
import { brandAndName, parseAddress, parseName } from "./naming.ts";
import { lookUpInfo, type PerfumeInfo } from "./scento.ts";
import {
  type ListedProduct,
  PageNotUnderstood,
  type ParsedOffer,
  type ShopAdapter,
} from "./shops/adapter.ts";
import { acqueProfumeria } from "./shops/acque_profumeria.ts";
import { almacen } from "./shops/almacen.ts";
import { arabicParfums } from "./shops/arabic_parfums.ts";
import { douglas } from "./shops/douglas.ts";
import { druni } from "./shops/druni.ts";
import { easycosmetic } from "./shops/easycosmetic.ts";
import { tendance } from "./shops/tendance.ts";
import { beautytheshop } from "./shops/beautytheshop.ts";
import { incenza } from "./shops/incenza.ts";
import { liberty } from "./shops/liberty.ts";
import { cheProfumo } from "./shops/che_profumo.ts";
import { myOrigines } from "./shops/my_origines.ts";
import { newscent } from "./shops/newscent.ts";
import { perfumesCompanhia } from "./shops/perfumes_companhia.ts";
import { parfumdreams } from "./shops/parfumdreams.ts";
import { parfumgroup } from "./shops/parfumgroup.ts";
import { perfumesClub } from "./shops/perfumes_club.ts";
import { primor } from "./shops/primor.ts";
import { scentamor } from "./shops/scentamor.ts";
import type { Concentration, Gender, OfferType, ShopId } from "./types.ts";

export interface Product {
  id: number;
  shop: ShopId;
  url: string;
  title: string;
}

/** A row for save_catalogue(). */
export interface Listed {
  url: string;
  title: string;
  match_key: string;
  gender: Gender;
  concentration: Concentration;
  offer_type: OfferType;
  family?: string;
}

export interface PerfumeRow {
  brand: string;
  name: string;
  concentration: Concentration;
  /** Its notes were never looked up, or too long ago. */
  infoDue: boolean;
}

export interface Store {
  /** Null when there is no such perfume. */
  productsOf(perfume: number): Promise<Product[] | null>;
  /** "read" for the one caller to read the page now, else how it stands. */
  claimProduct(product: number): Promise<"read" | ShopStatus>;
  /** Returns the perfume, which changes when two turn out to be one. */
  savePage(
    product: number,
    offers: ParsedOffer[],
    complete: boolean,
    brand: string,
    name: string,
  ): Promise<number>;
  /** The scent family the shop writes. */
  saveFamily(product: number, family: string): Promise<void>;
  markFailed(product: number, unreadable: boolean): Promise<void>;
  perfumeOf(perfume: number): Promise<PerfumeRow>;
  saveInfo(perfume: number, info: PerfumeInfo | null): Promise<void>;
  /** How many of the shop's addresses were listed today, and in three weeks. */
  listCounts(shop: ShopId): Promise<{ today: number; lately: number }>;
  /** Returns how many were new. */
  saveCatalogue(shop: ShopId, listed: Listed[]): Promise<number>;
  /** Where the schedule goes on; null when the list was read to its end. */
  saveListProgress(shop: ShopId, next: number | null): Promise<void>;
  /** Followed perfumes with a page to read, the longest unread first. */
  followedDue(): Promise<number[]>;
}

export interface Deps {
  store: Store;
  /** Fetcher.get. */
  get(source: Source, url: string): Promise<string>;
  now(): number;
  /** When this worker is stopped, whatever it is doing. */
  stoppedAt?: number;
}

export interface ListRead {
  listed: number;
  added: number;
  /** Where the next call goes on; null when the list was read to its end. */
  next: number | null;
}

export interface FollowedRead {
  refreshed: number;
  /** For the next run. */
  left: number;
}

/** "reading": someone else is, just now. */
export type ShopStatus = "fresh" | "updated" | "reading" | "failed" | "paused";
export interface Refreshed {
  perfume: number;
  shops: { shop: ShopId; status: ShopStatus }[];
}

const ADAPTERS: Record<ShopId, ShopAdapter> = {
  primor,
  pc: perfumesCompanhia,
  cheprofumo: cheProfumo,
  myorigines: myOrigines,
  acque: acqueProfumeria,
  liberty,
  scentamor,
  parfumgroup,
  parfumdreams,
  newscent,
  arabicparfums: arabicParfums,
  perfumesclub: perfumesClub,
  douglas,
  druni,
  easycosmetic,
  tendance,
  beautytheshop,
  incenza,
  almacen,
};
// An Edge Function may run 150 s; a page with all its sizes takes up to 40 s.
const BUDGET_MS = 90_000;
// The longest part of a list.
const PART_MS = 40_000;
const BATCH = 500;

export async function refreshPerfume(
  perfume: number,
  deps: Deps,
  /** No page is begun after this. */
  until = deps.now() + BUDGET_MS,
): Promise<Refreshed | null> {
  const products = await deps.store.productsOf(perfume);
  if (!products) return null;
  const ids: number[] = [perfume];
  const shops = [...new Set(products.map((p) => p.shop))];
  // The shops side by side, the pages of one shop one after the other.
  const results = await Promise.all(
    shops.map(async (shop): Promise<Refreshed["shops"][number]> => {
      const statuses: ShopStatus[] = [];
      for (const product of products.filter((p) => p.shop === shop)) {
        statuses.push(
          deps.now() > until
            ? "failed"
            : await refreshProduct(product, deps, (id) => ids.push(id)),
        );
        if (statuses.includes("paused")) break;
      }
      const worst = (["paused", "failed", "reading", "updated"] as const).find((
        s,
      ) => statuses.includes(s));
      return { shop, status: worst ?? "fresh" };
    }),
  );
  const current = Math.min(...ids);
  await refreshInfo(current, deps);
  return { perfume: current, shops: results };
}

async function refreshProduct(
  product: Product,
  { store, get }: Deps,
  savedAs: (perfume: number) => void,
): Promise<ShopStatus> {
  const claim = await store.claimProduct(product.id);
  if (claim !== "read") return claim;
  const adapter = ADAPTERS[product.shop];
  try {
    const page = adapter.parsePage(
      await get(product.shop, product.url),
      product.url,
    );
    const offers = [...page.offers];
    let problem: unknown = null;
    for (const url of page.moreUrls) {
      try {
        offers.push(
          ...adapter.parsePage(await get(product.shop, url), url).offers,
        );
      } catch (error) {
        // One size no longer sold says nothing about the others.
        if (error instanceof PageGone) continue;
        problem = error;
        break;
      }
    }
    if (offers.length === 0) {
      throw problem ?? new PageNotUnderstood("no size could be read");
    }
    const { brand, name } = brandAndName(product.title, page.brand);
    savedAs(
      await store.savePage(
        product.id,
        [...new Map(offers.map((offer) => [offer.sku, offer])).values()],
        problem === null,
        brand,
        name,
      ),
    );
    if (page.family) {
      // The prices are saved: they are what this page was read for.
      await store.saveFamily(product.id, page.family)
        .catch((error) => console.error(`${product.url}, family: ${error}`));
    }
    if (problem === null) return "updated";
    console.error(`${product.url}, in part: ${problem}`);
    return problem instanceof SourcePaused ? "paused" : "failed";
  } catch (error) {
    if (error instanceof SourcePaused) return "paused";
    if (error instanceof PageGone) {
      savedAs(await store.savePage(product.id, [], true, "", ""));
      return "updated";
    }
    await store.markFailed(product.id, error instanceof PageNotUnderstood);
    console.error(`${product.url}: ${error}`);
    return "failed";
  }
}

async function refreshInfo(id: number, { store, get }: Deps): Promise<void> {
  const perfume = await store.perfumeOf(id);
  if (!perfume.infoDue || !perfume.brand) return;
  const { brand, name, concentration } = perfume;
  try {
    const info = await lookUpInfo(
      brand,
      name,
      concentration,
      (url) => get("scento", url),
    );
    await store.saveInfo(id, info);
  } catch (error) {
    // The prices matter more; the notes are asked for again next time.
    console.error(`Scento, ${brand} ${name}: ${error}`);
  }
}

/** The followed perfumes that are due, as many as fit in one run. */
export async function refreshFollowed(deps: Deps): Promise<FollowedRead> {
  const until = deps.now() + BUDGET_MS;
  const due = await deps.store.followedDue();
  let refreshed = 0;
  for (const [index, perfume] of due.entries()) {
    if (deps.now() > until) return { refreshed, left: due.length - index };
    try {
      // Null: merged into another since the list was made.
      if (await refreshPerfume(perfume, deps, until)) refreshed++;
    } catch (error) {
      console.error(`perfume ${perfume}: ${error}`);
    }
  }
  return { refreshed, left: 0 };
}

/** Reads the shop's list from `start` until it ends (next: null) or the time does. */
export async function refreshCatalogue(
  shop: ShopId,
  start: number,
  { store, get, now, stoppedAt = Infinity }: Deps,
): Promise<ListRead> {
  const until = Math.min(now() + BUDGET_MS, stoppedAt - PART_MS);
  const read: ListRead = { listed: 0, added: 0, next: start };
  // The same one for every part: an adapter may keep what it got with it.
  const getOf = (url: string) => get(shop, url);
  const readPart = async (from: number) => {
    try {
      return await ADAPTERS[shop].readList(getOf, from);
    } catch (error) {
      // Not a list any more: asked for again next week, not in five minutes.
      if (
        error instanceof PageNotUnderstood || error instanceof PageGone ||
        error instanceof NotAllowed
      ) {
        await store.saveListProgress(shop, null);
      }
      throw error;
    }
  };
  while (read.next !== null) {
    const { products, next } = await readPart(read.next);
    const listed = products.flatMap((product) => listedAs(shop, product));
    for (let i = 0; i < listed.length; i += BATCH) {
      read.added += await store.saveCatalogue(shop, listed.slice(i, i + BATCH));
    }
    read.listed += listed.length;
    read.next = next;
    if (next !== null) await store.saveListProgress(shop, next);
    if (now() > until) break;
  }
  if (read.next === null) {
    // Nothing is ever removed, but a list this short means its page changed.
    // Read it was, either way: asking again now would read the same pages.
    await store.saveListProgress(shop, null);
    const { today, lately } = await store.listCounts(shop);
    if (today === 0 || today < lately / 2) {
      throw new Error(`${shop}'s list has only ${today} of ${lately} perfumes`);
    }
  }
  return read;
}

function listedAs(
  shop: ShopId,
  { url, name, family }: ListedProduct,
): Listed[] {
  const perfume = name ? parseName(name) : parseAddress(shop, url);
  if (!perfume) return [];
  return [{
    url,
    title: perfume.title,
    match_key: perfume.matchKey,
    gender: perfume.gender,
    concentration: perfume.concentration,
    offer_type: perfume.offerType,
    ...(family && { family }),
  }];
}
