import { NotAllowed, PageGone } from "../fetcher.ts";
import { familyOf } from "../families.ts";
import { decodeEntities } from "../html.ts";
import { offerTypeOf, slugOf } from "../naming.ts";
import { centsOf, gtinOf } from "../structured_data.ts";
import {
  type Get,
  type ListedProduct,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.douglas.pt";

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`);

const everywhere = (pattern: RegExp) => new RegExp(pattern, "g");

// How strong it is, in the words of the addresses; the first found is it.
const STRENGTHS: [RegExp, string][] = [
  [word("parfum-d-eau"), "deau eau de parfum"],
  [word("eau-de-(?:parfum|perfume)|edp"), "eau de parfum"],
  [word("eau-de-toilette(?:-concentree)?|edt"), "eau de toilette"],
  [word("eau-de-cologne|edc|cologne|colonia"), "eau de cologne"],
  [word("extrait-de-parfum"), "extrait de parfum"],
  [word("(?:essence-de-)?parfum"), "parfum"],
];

// Alone, these words say it only for some houses: elsewhere they are a cream,
// a foundation or a shampoo.
const ONLY_FOR: [RegExp, string][] = [
  [/^dior-.*-extrait(?![a-z])/, "extrait de parfum"],
  [/^dior-.*-perfume(?![a-z])/, "parfum"],
  [/^clinique-.*-perfume(?![a-z])/, "eau de parfum"],
  [
    /^(?:lancome-la-vie-est-belle|loewe|givenchy|carolina-herrera)-.*elixir(?![a-z])/,
    "eau de parfum",
  ],
  [
    /^(?:hugo-boss|rabanne|montblanc|dolce-gabbana|giorgio-armani|azzaro)-.*-elixir(?![a-z])/,
    "parfum",
  ],
];

const OTHER_THINGS = word(
  "recharge|hair|cheveux|cabelos?|mist|deo|stick|atomizer|oil|mini|discovery|kit|foundation|" +
    "bain|shampoo|creme|lait|lotion|sem-perfume|home|serum|bioserum",
);

/** The bottle, and what the shop says of the scent: not the name. */
const NOT_THE_NAME =
  /-notas-.*$|(?<![a-z])(?:spray|vapo|vapori?zador|twist-and-spray|(?:de-viagem-)?recarregavel|refillable|limited-edition|edicao-limitada(?:-\d{4})?|with(?:out)?-stand|refill-bottle|refill|recarga|\d+-?ml-set)(?![a-z])/g;

const SET_SIZE = /(?<![a-z0-9])(\d+)-?ml-set$/;
const REFILL = word("refill|recarga");

/** Names the shop writes in its own way. */
const WRITTEN: [RegExp, string][] = [
  [/^giorgio-armani-(code|acqua-di-gio)-homme(?![a-z])/, "giorgio-armani-$1"],
  // The women's: his are all "code-homme".
  [
    /^giorgio-armani-armani-code-eau-de-parfum$/,
    "giorgio-armani-code-femme-eau-de-parfum",
  ],
  [
    /^(gucci-guilty|issey-miyake-l-eau-d-issey)-homme(?![a-z])/,
    "$1-pour-homme",
  ],
  [/^rabanne-paco-rabanne(?![a-z])/, "rabanne"],
  [/^rabanne-1-million-men(?![a-z])/, "rabanne-1-million"],
  [/^dolce-gabbana-the-one-men(?![a-z])/, "dolce-gabbana-the-one-for-men"],
];

const FOR_HIM = word("homme|men|man|him|uomo");
const FOR_HER = word("femme|women|woman|her|donna");

/** The product in the words parseName() knows; null when it is no perfume. */
function nameOf(slug: string): string | null {
  const written = WRITTEN.reduce(
    (text, [theirs, ours]) => text.replace(theirs, ours),
    slug,
  );
  const size = slug.match(SET_SIZE)?.[1];
  if (
    OTHER_THINGS.test(slug) || (/-set$/.test(slug) && !(Number(size) >= 10))
  ) return null;
  const strength = STRENGTHS.find(([pattern]) => pattern.test(written));
  const other = ONLY_FOR.find(([pattern]) => pattern.test(slug));
  if (!strength && !other) return null;
  const name = written
    .replace(everywhere(strength?.[0] ?? word("extrait|perfume")), "-")
    .replace(NOT_THE_NAME, "-");
  const both = `${slug} ${written}`;
  const [him, her] = [FOR_HIM.test(both), FOR_HER.test(both)];
  return [
    name,
    strength?.[1] ?? other?.[1],
    size ? "coffret" : REFILL.test(slug) ? "refill" : "",
    him === her ? "" : him ? "para homem" : "para mulher",
  ].join(" ").replace(/[\s-]+/g, " ").trim();
}

/** Every perfume but Chanel's. Each size has an address of its own, and the
 * page of one shows them all: the newest of a name stands for it. What is
 * sold out for good often has an older page, all by itself. */
async function everyPerfume(get: Get): Promise<ListedProduct[]> {
  const xml = await get(`${origin}/products-0.xml`);
  const newest = new Map<string, string>();
  for (const [, slug, id] of xml.matchAll(/\/p\/([^<]+)-(\d+)<\/loc>/g)) {
    if (!(Number(newest.get(slug) ?? -1) > Number(id))) newest.set(slug, id);
  }
  if (newest.size === 0) throw new PageNotUnderstood("no products");
  return [...newest].flatMap(([slug, id]) => {
    // Chanel's say only "chanel-eau-de-parfum-vaporizador".
    const name = slug.startsWith("chanel-") ? null : nameOf(slug);
    return name ? [{ url: `${origin}/p/${slug}-${id}`, name }] : [];
  });
}

/** The pages of Chanel's lines, asked for once in a run. */
const lines = new WeakMap<Get, Promise<string[]>>();

async function askLines(get: Get): Promise<string[]> {
  const xml = await get(`${origin}/brands-0.xml`);
  const found = xml.matchAll(
    /\/b\/chanel\/perfumes-(?:femininos|masculinos)\/[^/<]+\/(?=<)/g,
  );
  return [...new Set([...found].map(([path]) => path))].sort();
}

/** Small ones for the bag, their refills, and what is no perfume. */
const NOT_CHANEL = /twist-and-spray|recarga|recarregavel|carteira|viagem/;

/** Chanel's perfumes on the page of a line: only there are they named. */
function chanelIn(html: string): ListedProduct[] {
  const cards = html.matchAll(
    /<a href="([^"]+\/p\/(chanel-[^"]+)-\d+)"\s+class="product-name[^>]*>([\s\S]*?)<\/a>/g,
  );
  return [...cards].flatMap(([, url, slug, card]) => {
    const said = (what: string) =>
      oneLine(card.match(`class="e-product-${what}">([^<]*)`)?.[1] ?? "");
    const line = said("line")
      .replace(/^N°5 L'EAU$/i, "5 L'Eau")
      .replace(/^N°\s?/, "N")
      .replace(/^(.+?)(?: DE)? CHANEL$/i, "$1");
    if (!line || NOT_CHANEL.test(slug) || OTHER_THINGS.test(slug)) return [];
    const rest = slug.replace(/^chanel-/, "").replace("gabrielle-chanel", "");
    const found = STRENGTHS.find(([pattern]) => pattern.test(rest));
    const filed = said("category").match(/^eau de (?:parfum|toilette)$/i);
    const strength = found
      ? `${
        rest.replace(everywhere(found[0]), "-").replace(NOT_THE_NAME, "-")
      } ${found[1]}`
      : filed?.[0].toLowerCase();
    return strength
      ? [{
        url,
        name: `Chanel ${line} ${strength}`.replace(/[\s-]+/g, " ").trim(),
      }]
      : [];
  });
}

/** `start` 0 is the whole shop; the others, the pages of Chanel's lines. */
async function readList(get: Get, start: number) {
  if (start === 0) return { products: await everyPerfume(get), next: 1 };
  if (!lines.has(get)) lines.set(get, askLines(get));
  const all = await lines.get(get)!;
  if (all.length === 0) throw new PageNotUnderstood("no lines of Chanel");
  const next = start < all.length ? start + 1 : null;
  // There are fewer since the last run.
  if (start > all.length) return { products: [], next };
  try {
    return { products: chanelIn(await get(origin + all[start - 1])), next };
  } catch (error) {
    // One line without a page says nothing about the others.
    if (!(error instanceof PageGone || error instanceof NotAllowed)) {
      throw error;
    }
    console.error(`${all[start - 1]}: ${error}`);
    return { products: [], next };
  }
}

const oneLine = (text: string) =>
  decodeEntities(text).replace(/\s+/g, " ").trim();

const numberIn = (address: string) => address.match(/\/p\/.*-(\d+)$/)?.[1];

function parsePage(html: string, url: string): ParsedPage {
  // What the page tells the shop's own search about the product and its sizes.
  const [, described] = html.split('<div class="nosto_product"');
  if (!described) throw new PageNotUnderstood("no product");
  const [product, ...several] = described.split('<span class="nosto_sku">');
  const said = (text: string, what: string) =>
    oneLine(
      text.match(`<span class="${what}" translate="no">([^<]*)</span>`)?.[1] ??
        "",
    );
  const ours = numberIn(url);
  const sizes = (several.length > 0 ? several : [product]).map((text) => ({
    text,
    sku: said(text, several.length > 0 ? "id" : "product_id"),
    at: said(text, "url"),
  }));
  if (!ours || !sizes.some(({ sku }) => sku === ours)) {
    throw new PageNotUnderstood(`the page of ${sizes[0].sku}`);
  }
  // The list has the newest size of a name. Two addresses of one page would
  // show all its sizes twice.
  const slug = url.replace(/\d+$/, "");
  const newer = sizes.some(({ at }) =>
    at.replace(/\d+$/, "") === slug && Number(numberIn(at)) > Number(ours)
  );
  if (newer && !slug.includes("/p/chanel-")) throw new PageGone(url);

  const gtin = gtinOf(html.match(/itemprop="gtin13"\s+content="(\d+)"/)?.[1]);
  // Whose barcode it is: asked for one size, the shop may show another.
  const shown = numberIn(
    html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? "",
  );
  const chosen = html.match(/class="wns-pdp-variant-row__name">([^<]*)</)?.[1];
  const currency = said(product, "price_currency_code");
  const offers = sizes.flatMap(({ text, sku, at }): ParsedOffer[] => {
    const name = slugOf(said(text, "name"));
    const set = name.match(SET_SIZE)?.[1];
    const size = said(text, "Size") ||
      (several.length === 0 ? oneLine(chosen ?? "") : "");
    const sizeMl = Number(set ?? size.match(/^(\d+) ?ml$/i)?.[1]) || null;
    if (!sizeMl || !sku) return [];
    return [{
      sku,
      gtin: sku === shown ? gtin : null,
      sizeMl,
      offerType: set
        ? "gift_set"
        : offerTypeOf(`${name} ${at}`) === "refill"
        ? "refill"
        : "bottle",
      priceCents: centsOf(said(text, "price"), currency),
      inStock: said(text, "availability") === "InStock",
      contents: null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  // Several come in the order of the alphabet: none is the first.
  const scents = said(product, "Fragrância");
  const family = scents.includes(",") ? null : familyOf(scents);
  return {
    brand: said(described, "brand"),
    offers,
    moreUrls: [],
    ...(family ? { family } : {}),
  };
}

export const douglas: ShopAdapter = {
  id: "douglas",
  origin,
  readList,
  parsePage,
};
