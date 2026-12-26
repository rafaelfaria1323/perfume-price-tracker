import { NotAllowed, PageGone } from "../fetcher.ts";
import { familyOf } from "../families.ts";
import { decodeEntities } from "../html.ts";
import { parseName, slugOf } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  listOf,
  structuredData,
  textOf,
} from "../structured_data.ts";
import {
  type Get,
  type ListedProduct,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.perfumesclub.pt";

/** A product as a house's page shows it. */
interface Card {
  url: string;
  house: string;
  name: string;
  /** "Eau de Parfum - Perfumes de nicho", "Coffret de perfume". */
  kind: string;
  forWhom: string;
  family: string;
}

const oneLine = (html: string) =>
  decodeEntities(html).replace(/\s+/g, " ").trim();

const attribute = (html: string, name: string) =>
  oneLine(html.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "");

const FOR_WHOM: Record<string, string> = { 1: "para mulher", 2: "para homem" };

function cardOf(html: string): Card | null {
  // "?pid=" only chooses the size on show.
  const path = html.match(/\shref="(\/pt\/[^/"]+\/[^/"]+\/p_\w+\/)["?]/)?.[1];
  const kind = html.match(/<em>[^<]*<\/em>\s*<span>([^<]*)<\/span>/)?.[1];
  if (!path || kind === undefined) return null;
  return {
    url: origin + path,
    house: attribute(html, "data-bn"),
    name: attribute(html, "data-nombre"),
    kind: oneLine(kind).replace(/ (?:for \S+|unisex)$/, ""),
    forWhom: FOR_WHOM[attribute(html, "data-sexo")] ?? "",
    family: attribute(html, "data-d7"),
  };
}

const CONCENTRATION = /^Eau de (?:Parfum|Toilette|Cologne)\b/;
const SET = /^(?:Coffret|Caixa) de perfume/;
const REFILL = /\b(?:recarga|refil|reenchimento)\b/i;
/** For hair or babies, sets filed under bottles, balms and gels. */
const OTHER_THINGS =
  /cabelo|beb[eé]|\b(?:caso|case|estojo|lote|conjunto|coffret|gel|s[oó]lido)\b|b[aá]lsamo/i;

// The shop has its names translated by a machine.
const WRITTEN: [RegExp, string][] = [
  [/\bo vaporizador de perfume onyx\b/i, "The Onyx Parfum"],
  [/\b(?:vaporizador|vapor|vapo)\b/gi, " "],
  [
    /\b(?:extrait|extract|extrato)(?: de)?(?: (?:parfum|perfume))?(?!\p{L})/giu,
    "Extrait de Parfum",
  ],
  [/\belixir de (?:parfum|perfume)\b/i, "Elixir"],
  [/(?<!\p{L})água doce(?!\p{L})/giu, "Agua Fresca"],
  [
    /(?<!\p{L})(?:bem-estar da )?água perfumada(?: (?:de |para o )?bem-estar)?(?!\p{L})/giu,
    "Eau Parfumee",
  ],
  [/(?<!\p{L})água de giò(?!\p{L})/iu, "Acqua di Giò"],
  [/\besta é ela\b/i, "This Is Her"],
  [/\beste é ele\b/i, "This Is Him"],
  // "Nº 5" is "N5" elsewhere.
  [/\bn\s?[º°.]\s?(?=\d)/gi, "N"],
];
// The shop files a parfum under "Eau de Parfum" too; its name then says it.
const PARFUM: [RegExp, string][] = [
  [/\b(?:elixir parfum(?: elixir)?|parfum elixir)\b/i, "Elixir"],
  [/\ble parfum(?= pour homme$)/i, ""],
  [/(?<!\beau de )\b(?:le )?parfum$/i, ""],
  [/(?<!\beau de )\bparfum intense$/i, "Intense"],
];
/** "Lalique Le Parfum", and this one, are eaux de parfum with that name. */
const MON_PREMIER = /\bmon premier parfum$/i;

/** The last part of an address: "sauvage-parfum-vaporizador". */
const slugIn = (url: string) => decodeURIComponent(url.split("/")[5]);

/** The perfume in the words parseName() knows; null when it is none. */
function nameOf(card: Card): string | null {
  const [filed] = card.kind.match(CONCENTRATION) ?? [];
  if (!filed || OTHER_THINGS.test(`${card.kind} ${card.name}`)) return null;
  const name = WRITTEN.reduce(
    (text, [pattern, word]) => text.replace(pattern, word),
    card.name.replaceAll("’", "'"),
  ).trim();
  const slug = slugIn(card.url);
  // Sometimes only the address has the rest of the name.
  const intense = /(?:eau-de-(?:parfum|toilette)|ed[pt])-intense(?!-elixir)/
    .test(slug) && !/intens/i.test(name);
  const [said, concentration] = strengthOf(card, name, filed, slug);
  return [
    card.house,
    said,
    intense ? "Intense" : "",
    concentration,
    REFILL.test(card.kind) ? "refill" : "",
    card.forWhom,
  ].filter(Boolean).join(" ");
}

/** The name without its concentration, and the concentration. */
function strengthOf(card: Card, name: string, filed: string, slug: string) {
  // "Sauvage elixir de perfume", and an extrait, say it with that one word.
  if (/\belixir de (?:parfum|perfume)\b/i.test(card.name)) return [name, ""];
  if (/\bextrait de parfum\b/i.test(name)) return [name, ""];
  // "L'Eau de Toilette" is a name.
  const own = name.match(/(?<!l')\beau de (?:parfum|toilette|cologne)$/i);
  if (own?.index) return [name.slice(0, own.index).trim(), own[0]];
  if (filed !== "Eau de Parfum") return [name, filed];
  const pattern = MON_PREMIER.test(name)
    ? undefined
    : PARFUM.find(([pattern]) => pattern.test(name));
  if (pattern) {
    const rest = name.replace(...pattern).replace(/\s+/g, " ").trim();
    const house = slugOf(card.house);
    return rest && slugOf(rest) !== house ? [rest, "Parfum"] : [name, filed];
  }
  const parfum = /(?<!eau-de|le|de)-parfum-vaporizador$|-elixir-parfum(?:-|$)/
    .test(slug);
  return [name, parfum ? "Parfum" : filed];
}

/** A set as its bottle, with the concentration the bottle has: the set's own
 * name is translated ("Caso Mojo Galáctico"), and only its page tells what is
 * inside. The address keeps the name. Null unless one bottle fits. */
function setOf(card: Card, bottles: Card[]): ListedProduct | null {
  const [, slug] = slugIn(card.url)
    .match(/^(.+?)-(?:lote|estuche)(?:-\d+)?$/) ?? [];
  if (!slug) return null;
  const found = new Map<string, ListedProduct>();
  for (const bottle of bottles) {
    const name = nameOf(bottle);
    const perfume = name && parseName(name);
    if (!perfume) continue;
    const { title, matchKey, concentration } = perfume;
    const named = nameOf({
      ...card,
      name: slug.replaceAll("-", " "),
      kind: bottle.kind,
    });
    const same = named && parseName(named);
    if (!same || same.matchKey !== matchKey) continue;
    // "eros-parfum-lote" is not the eau de parfum's.
    if (same.concentration === "parfum" && concentration !== "parfum") continue;
    // parsePage() compares it with what the box holds.
    found.set(concentration, {
      url: `${card.url}#${slugOf(concentration)}`,
      name: `${title} ${concentration} coffret ${card.forWhom}`.trim(),
    });
  }
  return found.size === 1 ? [...found.values()][0] : null;
}

const FAMILIES: Record<string, string> = {
  "Afrutado": "Frutado",
  "Almizcle": "Almiscarado",
  "Amaderado": "Amadeirado",
  "Fresco acuático": "Aquático",
};

/** Several come in the order of the alphabet: which one is first, nobody says. */
function familyIn(told: string): { family?: string } {
  const family = told.includes("/") ? null : familyOf(FAMILIES[told] ?? told);
  return family ? { family } : {};
}

function listed(cards: Card[]): ListedProduct[] {
  const bottles = cards.filter((card) => !REFILL.test(card.kind));
  const shown = new Set(bottles.map((card) => card.url));
  return cards.flatMap((card) => {
    // A refill has its bottle's address: that page tells both.
    if (REFILL.test(card.kind) && shown.has(card.url)) return [];
    if (SET.test(card.kind)) return setOf(card, bottles) ?? [];
    const name = nameOf(card);
    return name ? [{ url: card.url, name, ...familyIn(card.family) }] : [];
  });
}

const cardsIn = (html: string) =>
  html.split(/(?=<div id="\w+" class="productList )/).slice(1);

// A house's page shows its first 56 products, and robots.txt closes the next
// ones: a bigger house is read by whom its perfumes are for as well.
const FULL = 56;
const PARTS = ["fm", "mulher/fms", "homem/fms"];

/** The houses with perfumes, asked for once in each run. */
const houses = new WeakMap<Get, Promise<string[]>>();

async function askHouses(get: Get): Promise<string[]> {
  const sitemap = await get(`${origin}/sitemap-FM.xml`);
  const found = sitemap.matchAll(
    /\/pt\/perfume_tipo-de-perfume\/([^/<]+)\/fm\/</g,
  );
  return [...new Set([...found].map(([, house]) => house))].sort();
}

/** `start` is the house, times 10, and its part. */
async function readList(get: Get, start: number) {
  if (!houses.has(get)) houses.set(get, askHouses(get));
  const all = await houses.get(get)!;
  if (all.length === 0) throw new PageNotUnderstood("no houses");
  const [at, part] = [Math.floor(start / 10), start % 10];
  const nextHouse = at + 1 < all.length ? (at + 1) * 10 : null;
  // The sitemap got shorter since the last run.
  if (at >= all.length) return { products: [], next: null };
  let html: string;
  try {
    html = await get(`${origin}/pt/perfume/${all[at]}/${PARTS[part]}/`);
  } catch (error) {
    // One house without a page says nothing about the others.
    if (!(error instanceof PageGone || error instanceof NotAllowed)) {
      throw error;
    }
    console.error(`${all[at]}: ${error}`);
    return { products: [], next: nextHouse };
  }
  // A house may have none left; when all have none, refreshCatalogue() says so.
  const cards = cardsIn(html);
  const more = part > 0 || cards.length >= FULL;
  return {
    products: listed(cards.map(cardOf).filter((card) => card !== null)),
    next: more && part + 1 < PARTS.length ? start + 1 : nextHouse,
  };
}

/** "Eau de Parfum" and "Parfum" are one word for this shop. */
const strengthIn = (text: string) =>
  text.match(/\b(?:toilette|cologne|parfum|elixir)\b/i)?.[0].toLowerCase()
    .replace("elixir", "parfum");

function parsePage(html: string, url: string): ParsedPage {
  const [address, expected] = url.split("#");
  const product = structuredData(html).find((d) => d["@type"] === "Product");
  if (!product) throw new PageNotUnderstood("no product");
  const isSet = SET.test(oneLine(textOf(product.category)));
  // What each size is called: "BURBERRY GODDESS eau de parfum recarga 150 ml".
  const names = new Map(
    [...html.matchAll(/<div id="divBtnCompra_(\d+)"[^>]*>/g)]
      .map(([tag, id]) => [id, attribute(tag, "data-nombre")]),
  );
  const contents = new Map(
    [...html.matchAll(
      /<div id="descripcion_(\d+)"[^>]*>\s*<span[^>]*>Conte[^<]*<\/span>\s*<span[^>]*>([^<]*)<\/span>/g,
    )].map(([, id, text]) => [id, oneLine(text)]),
  );
  const offers = listOf(product.offers).flatMap((offer): ParsedOffer[] => {
    if (textOf(offer.url) !== address) {
      throw new PageNotUnderstood(`the page of ${textOf(offer.url)}`);
    }
    const [sku] = textOf(offer.sku).split("-");
    const name = names.get(sku);
    if (!sku || name === undefined) {
      throw new PageNotUnderstood("a size without a name");
    }
    const inside = contents.get(sku) ?? null;
    const size = isSet
      ? inside
      : isObject(offer.additionalProperty)
      ? textOf(offer.additionalProperty.value)
      : "";
    const sizeMl = Number(
      size?.match(isSet ? /(?<![\d.,])(\d+) ?ml\b/i : /^(\d+) ?ml$/i)?.[1],
    ) || null;
    // Not a set of the perfume's other concentration, nor a size not in ml.
    if (
      isSet
        ? !inside || strengthIn(inside) !== strengthIn(expected ?? "")
        : sizeMl === null || OTHER_THINGS.test(name)
    ) return [];
    return [{
      sku,
      gtin: gtinOf(offer.gtin13),
      sizeMl,
      offerType: isSet ? "gift_set" : REFILL.test(name) ? "refill" : "bottle",
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: isSet ? inside : null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return {
    brand: isObject(product.brand) ? oneLine(textOf(product.brand.name)) : "",
    offers,
    moreUrls: [],
  };
}

export const perfumesClub: ShopAdapter = {
  id: "perfumesclub",
  origin,
  readList,
  parsePage,
};
