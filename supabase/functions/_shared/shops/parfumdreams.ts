import { NotAllowed, PageGone } from "../fetcher.ts";
import { decodeEntities } from "../html.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  type Json,
  listOf,
  structuredData,
  textOf,
} from "../structured_data.ts";
import type { OfferType } from "../types.ts";
import {
  type Get,
  type ListedProduct,
  PageNotUnderstood,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.parfumdreams.pt";

// As the other shops write the house.
const HOUSES: Record<string, string> = {
  "INITIO Parfums Privés": "Initio",
  "Jaguar Classic": "Jaguar",
  "Jo Malone London": "Jo Malone",
  "Mercedes Benz Perfume": "Mercedes Benz",
  "Montale": "Montale Paris",
  "Thameen London": "Thameen",
  "XERJOFF Casamorati": "Casamorati",
};
const houseOf = (brand: string) => HOUSES[brand] ?? brand;

// The shop puts a perfume in a range, and says which one it is as its version:
// "Aqua Allegoria" and "Florabloom". Mostly both make the name. These ranges
// only group perfumes that have names of their own.
const ONLY_A_SHELF = new RegExp(
  "(?<!^private )collection|cole[cç][aã]o|collector|fragr[aâ]ncias|^perfumes (?:para|unissexo)|" +
    "classics$|classiques|^cl[aá]ssico$|l[eé]gendaires|mythiques|mati[eè]res|" +
    "^air, sea|^le nobili$|^signatures of the sun$|^as mulheres$|^les males$|^emporio armani you$|" +
    "^les (?:compositions|eaux|essences|fleurs|fra[iî]cheurs|[eé]l[eé]ments)|trilogy$|" +
    "^(?:colognes botaniques|eaux de parfum singulières|parfums remarquables|art nouveau)$",
  "i",
);
const ONLY_SHELVES = new Set([
  "Anfas",
  "Casamorati",
  "Giardino Benessere",
  "Histoires de Parfums",
  "Initio",
  "Maison Margiela",
  "Mancera",
  "Mizensir",
  "Montale Paris",
  "Moresque",
  "Nishane",
  "Simone Andreoli",
  "The Merchant Of Venice",
  "Valjues",
].map((house) => house.toLowerCase()));

/** Groups too, where no version says which perfume it is. */
const NOT_A_NAME =
  /^(?:prestige|murano exclusiv|clean & silky|royal addiction)$/i;

/** Names the shop translated, or writes in its own way. */
const TRANSLATED: [RegExp, string][] = [
  [/^linda gardénia$/i, "Gorgeous Gardenia"],
  [/^azul(?= \d|$)/i, "Blue"],
  [/^preto$/i, "Black"],
  [/^vermelho$/i, "Red"],
  [/^turquesa$/i, "Turquoise"],
  [/^hipersenso$/i, "Hypersense"],
  [/^fantasma$/i, "Fantasm"],
  [/^absolutely$/i, "Stronger With You Absolutely"],
  [/^40 nós$/i, "40 Knots"],
  [/^code homme$/i, "Code"],
  [/^homens$/i, "For Men"],
  [/^pastilha elástica$/i, "Bubble Gum"],
];

// "Eau de Parfum" in this shop's words, with its translations and slips. The
// first found is what it is.
const CONCENTRATIONS: [RegExp, string][] = [
  [
    /eau\s+de\s+par?fums?|eau\s+deparfum|[aá]gua\s+de\s+perfume/iu,
    "Eau de Parfum",
  ],
  [
    /eau\s+de\s+toilett?e|[aá]gua\s+de\s+toilette|toilet\s+water/iu,
    "Eau de Toilette",
  ],
  [
    /eau\s+de\s+cologne|[aá]gua\s+de\s+col[oó]nia|cologne|col[oó]nia/iu,
    "Eau de Cologne",
  ],
  [/extrait\s+de\s+parfums?/iu, "Extrait de Parfum"],
  [/(?:quint)?essence\s+d[eu]\s+parfum|(?:le\s+)?parfum/iu, "Parfum"],
  // Its translation of "Parfum", alone or with what follows here.
  [/^(?:o\s+)?perfume(?=$|\s+(?:spray|intense))/iu, "Parfum"],
].map(([pattern, is]) => [
  new RegExp(`(?<!\\p{L})(?:${(pattern as RegExp).source})(?!\\p{L})`, "iu"),
  is as string,
]);
const INTENSE = /(?<!\p{L})intens[aeo](?!\p{L})/giu;
/** To a name that says how strong it is the shop's "Intense" adds nothing. */
const HOW_STRONG =
  /(?<!\p{L})(?:le parfum|elixir|absolue?|(?:extra)?intens\w*)$/iu;

/** The bottle, not the perfume. */
const FORMAT =
  /(?<!\p{L})(?:em\s+)?(?:spray|spary|frasco\s+grandes\s+quantidades|vaporisateur|flakon|concentração\s+de|recarreg[aá]ve(?:l|is)|refillable|nachf[uü]llbar|concentr[eé]e?|gift\s+box|edi[cç][aã]o\s+limitada|limited\s+edition)(?!\p{L})/giu;
const REFILL = /(?<!\p{L})(?:recarga|refill)(?!\p{L})/iu;
const A_SET =
  /(?<!\p{L})(?:(?:gift|holiday|spring)\s+set|geschenkset|set|kit|bundle|pacote|conjunto.*)(?!\p{L})/iu;
// Some small ones to try, and what is no perfume.
const NOT_THIS =
  /descoberta|discovery|(?<!\p{L})(?:mini|duo|gel|huile|hair|cabelo|body|solid|oil)(?!\p{L})|miniatur/iu;
const SIZE = /(?<![\d.,])[\d.,]+\s*ml(?!\p{L}).*$/iu;

/** What the shop says of a bottle that is still the perfume of the page. */
const SAME_PERFUME =
  /^(?:tamanho de viagem|with(?:out)? stand|black|edi[cç][aã]o limitada|limited edition|(?:nova|new) (?:vers[aã]o|version)|recarreg[aá]ve(?:l|is)|refillable|nachf[uü]llbar)$/i;

const FOR_HER = /mulher|senhora|feminin/i;
const FOR_HIM = /homem|masculin|maculin|para ele/i;

/** What the list says of a product. */
export interface Said {
  house: string;
  /** For whom it is, or a collection: "Fragrâncias de mulher". */
  line: string;
  range: string;
  version: string;
  /** "Eau de Parfum Spray Intense". */
  article: string;
  /** What the size on show is: a refill, or what is in a set. */
  size: string;
}

const wordsOf = (text: string) =>
  text.normalize("NFD").replace(/[\p{M}'’]/gu, "").toLowerCase()
    .split(/[^\p{L}\d]+/u).filter(Boolean);
const saysAll = (text: string, words: string) => {
  const said = wordsOf(text);
  return wordsOf(words).every((word) => said.includes(word));
};

/** Whether the version is a whole name: "Icon Dude" of "Icon Pour Homme",
 * "New Sun" of "Sun". */
const repeats = (version: string, range: string) =>
  saysAll(version, range) ||
  (range.length > 3 && wordsOf(range)[0].length > 3 &&
    wordsOf(version)[0] === wordsOf(range)[0]);

/** The version without the words the range ends with: "Energy" of "Eros Energy",
 * "Bottled Beyond" of "Boss Bottled". */
function withoutOverlap(range: string, version: string): string {
  const [before, words] = [wordsOf(range), version.split(" ")];
  for (let n = words.length; n > 0; n--) {
    const same = wordsOf(words.slice(0, n).join(" ")).join(" ");
    if (same && before.slice(-n).join(" ") === same) {
      return words.slice(n).join(" ");
    }
  }
  return version;
}

/** The product in the words parseName() knows; null when it is no perfume, or
 * the shop does not say which one. */
export function listedName(said: Said): string | null {
  const set = said.size.includes("+");
  // Another scent of the range, by its size alone: "Your Power" of "Sign".
  const same = !said.size || set || REFILL.test(said.size) ||
    SAME_PERFUME.test(said.size);
  if (!same) return null;
  if (
    NOT_THIS.test(said.article) ||
    (set ? !holdsOne(said.size) : A_SET.test(said.article))
  ) {
    return null;
  }
  // What a set is comes from the first thing in it.
  const text = set ? said.size.split("+")[0].replace(SIZE, " ") : said.article;
  const found = CONCENTRATIONS.map(([pattern, is]) => ({
    at: text.match(pattern)?.[0],
    is,
  }))
    .find(({ at }) => at);
  if (!found) return null;
  // Its "Perfume Spray" is what every other shop calls an Eau de Parfum.
  if (said.house === "Clinique" && found.is === "Parfum") {
    found.is = "Eau de Parfum";
  }

  const house = houseOf(said.house);
  const [range, version] = [said.range, said.version].map((text) =>
    TRANSLATED.reduce(
      (name, [theirs, ours]) => name.replace(theirs, ours),
      text.replace(FORMAT, " ").trim(),
    )
  );
  const known = `${said.house} ${range} ${version}`;
  const more = (set ? `${said.article.replace(A_SET, " ")} ${text}` : text)
    .replace(found.at!, " ").replace(found.at!, " ")
    .replace(FORMAT, " ").replace(REFILL, " ").replace(INTENSE, " ")
    .split(/[\s,-]+/)
    .filter((word, i, all) =>
      /[\p{L}\d]/u.test(word) && !/^(?:de|em)$/i.test(word) &&
      !saysAll(known, word) &&
      all.indexOf(word) === i
    ).join(" ");

  const shelf = ONLY_A_SHELF.test(range);
  const which = version || (shelf ? more : "");
  if (!which && (shelf || NOT_A_NAME.test(range))) return null;
  const grouped = shelf || ONLY_SHELVES.has(house.toLowerCase()) ||
    repeats(which, range);
  const name = [
    which && grouped ? "" : range,
    grouped ? which : withoutOverlap(range, which),
    which === more ? "" : more,
    // Of a cologne, another perfume: elsewhere only how it is sold.
    found.is === "Eau de Cologne" && /concentr[eé]/i.test(text)
      ? "Concentree"
      : "",
  ]
    .filter(Boolean).join(" ");
  const forWhom = `${said.line} ${said.range}`;
  const intense = text.search(INTENSE) >= 0 && !HOW_STRONG.test(name);
  return [
    house,
    name,
    found.is,
    intense ? "Intense" : "",
    set ? "coffret" : REFILL.test(said.article) ? "refill" : "",
    FOR_HER.test(forWhom)
      ? "para mulher"
      : FOR_HIM.test(forWhom)
      ? "para homem"
      : "",
  ].filter(Boolean).join(" ").replace(/\s+/g, " ");
}

/** Whether a set is one perfume with something small, not several perfumes. */
function holdsOne(contents: string): boolean {
  const [first, ...others] = contents.split("+");
  return (millilitresOf(first) ?? 0) >= 10 &&
    !others.some((item) =>
      CONCENTRATIONS.some(([pattern]) => pattern.test(item)) &&
      !REFILL.test(item) &&
      (millilitresOf(item) ?? 0) >= 15
    );
}

const millilitresOf = (text: string): number | null => {
  const size = text.match(/(?<![\d.,])(\d+)(?:[.,]0+)?\s?ml(?!\p{L})/iu)?.[1];
  return size ? Number(size) : null;
};

const SMALLEST_ML = 10;

/** What a size is; null when it is left out. `product` is the name of the page,
 * `label` what the shop adds to it: "Recarga / 100 ml". */
export function sizeOf(product: string, label: string): {
  sizeMl: number;
  offerType: OfferType;
  contents: string | null;
} | null {
  const [size, ...before] = label.split(" / ").reverse();
  const said = before.reverse().join(" / ").trim();
  if (said.includes("+")) {
    return holdsOne(said)
      ? {
        sizeMl: millilitresOf(said.split("+")[0])!,
        offerType: "gift_set",
        contents: said,
      }
      : null;
  }
  const sizeMl = Number(size.match(/^(\d+)(?:[.,]0+)? ml$/)?.[1] ?? 0);
  const refill = REFILL.test(`${product} ${said}`);
  if (sizeMl < SMALLEST_ML || (said && !refill && !SAME_PERFUME.test(said))) {
    return null;
  }
  return { sizeMl, offerType: refill ? "refill" : "bottle", contents: null };
}

/** Known, and not wanted: less than 10 ml, or several perfumes. */
const isLeftOut = (label: string) =>
  label.includes("+") || /(?:^| )\d(?:[.,]\d+)? ml$/.test(label);

function parsePage(html: string, url: string) {
  const product = structuredData(html).find((d) =>
    d["@type"] === "ProductGroup"
  );
  if (!product || textOf(product.url) !== url) {
    throw new PageNotUnderstood(
      product ? `the page of ${textOf(product.url)}` : "no product",
    );
  }
  const name = oneLine(product.name);
  const variants = listOf(product.hasVariant).map((variant) => {
    const whole = oneLine(variant.name);
    const offer = listOf(variant.offers)[0];
    if (!whole.startsWith(`${name} `) || !offer) {
      throw new PageNotUnderstood(
        "a size of another product, or without a price",
      );
    }
    const label = whole.slice(name.length + 1);
    return { variant, offer, label, size: sizeOf(name, label) };
  });
  const offers = variants.flatMap(({ variant, offer, size }) => {
    if (!size) return [];
    const sku = textOf(variant.sku);
    if (!sku) throw new PageNotUnderstood("a size without a reference");
    return [{
      sku,
      gtin: gtinOf(variant.gtin13) ?? gtinOf(variant.gtin12),
      ...size,
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
    }];
  });
  if (offers.length === 0) {
    // For sale, but nothing we know: someone has to look.
    const unread = variants.some(({ offer, label }) =>
      inStock(offer.availability) && !isLeftOut(label)
    );
    if (unread || variants.length === 0) throw new PageNotUnderstood("no size");
    // Sold out: what was saved before is not for sale any more.
    throw new PageGone(url);
  }
  const brand = isObject(product.brand) ? oneLine(product.brand.name) : "";
  return { brand: houseOf(brand), offers, moreUrls: [] };
}

const oneLine = (text: unknown) =>
  decodeEntities(textOf(text)).replace(/\s+/g, " ").trim();

// Everything on sale, 30 products a page; what is sold out is in no list.
// `start` is the list, times 100, and its page.
const LISTS = [
  "Perfumes-para-mulher/Perfumes",
  "Perfumes-para-homem/Perfumes",
  "Perfumes-para-mulher/Coffrets-de-perfume-para-mulher",
  "Perfumes-para-homem/Coffrets-de-perfume-para-homem",
];

async function readList(get: Get, start: number) {
  const [at, page] = [Math.floor(start / 100), start % 100 || 1];
  const nextList = at + 1 < LISTS.length ? (at + 1) * 100 + 1 : null;
  let html: string;
  try {
    html = await get(
      `${origin}/Perfumes/${LISTS[at]}${page > 1 ? `?p=${page}` : ""}`,
    );
  } catch (error) {
    // This list is gone or moved; the others may still be there.
    const gone = error instanceof PageGone || error instanceof NotAllowed;
    if (!gone || nextList === null) throw error;
    console.error(`${LISTS[at]}, page ${page}: ${error}`);
    return { products: [], next: nextList };
  }
  const tiles = [
    ...html.matchAll(
      /<a href="([^"]+)" data-behaviour="product-variation-view"[^>]*?\sdata-props="([^"]*)"/g,
    ),
  ];
  if (tiles.length === 0) throw new PageNotUnderstood("no products");
  const products = tiles.map(([, href, props]) => listed(href, props))
    .filter((product) => product !== null);
  // No list has 99 pages; more would read the next list as this one.
  const more = page < 99 &&
    new RegExp(`\\?p=${page + 1}"[^>]*\\srel="next"`).test(html);
  return { products, next: more ? at * 100 + page + 1 : nextList };
}

function listed(href: string, props: string): ListedProduct | null {
  let tile: Json;
  try {
    const read = JSON.parse(decodeEntities(props));
    if (!isObject(read)) return null;
    tile = read;
  } catch {
    return null;
  }
  const name = listedName({
    house: textOf(tile.brandLine1),
    line: textOf(tile.brandLine2),
    range: textOf(tile.brandLine3),
    version: textOf(tile.additionalDescription),
    article: textOf(tile.articleDescription),
    size: textOf(tile.description),
  });
  const path = decodeEntities(href).split(/[?#]/)[0];
  return name && /^\/[^/]/.test(path) ? { url: origin + path, name } : null;
}

export const parfumdreams: ShopAdapter = {
  id: "parfumdreams",
  origin,
  readList,
  parsePage,
};
