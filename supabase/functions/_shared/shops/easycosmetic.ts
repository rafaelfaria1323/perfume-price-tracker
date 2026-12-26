import {
  centsOf,
  gtinOf,
  inStock,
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

const origin = "https://www.easycosmetic.de";
const SITEMAP = `${origin}/sitemap.xml`;

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g");

// The words parseName() knows. "L'Eau de Parfum" is Lancôme's and Chloé's way.
const STRENGTHS: [RegExp, string][] = [
  [/(?<=^prada-.*)-leau-de-toilette/, "-leau-eau-de-toilette"],
  [word("edp|leau-de-parfum"), "eau-de-parfum"],
  [word("edt|leau-de-toilette"), "eau-de-toilette"],
  [word("edc"), "eau-de-cologne"],
  [/(?<=-(?:elixir|absolu|essence|nectar|esprit))-de-parfum/, "-parfum"],
  [/^(jo-malone-.*)(?<!-eau-de)-cologne/, "$1-eau-de-cologne"],
];
const STRENGTH = word("eau-de-(?:parfum|toilette|cologne)|parfum|extrait");
const COLOGNE = /-(?:cologne|colonia)(?:-intense)?$/;

const OTHER_THINGS = word(
  "hair|haar|haarparfum|body|bath|bade|shower|dusch|duschgel|shampoo|conditioner|soap|seife|deo|" +
    "deodorant|lotion|balm|balsam|cream|creme|gel|oil|oel|huile|lhuile|powder|puder|mist|candle|" +
    "kerze|dinterieur|raumduft|diffuser|le-rouge-parfum|set|pen|solid|purse|taschenspray|twist|chain|" +
    "probe|sample|discovery|travel(?:-refill|-deluxe)?-set|mini-spray|atomizer|aftershave|" +
    "after-shave|purifying|renewing|wash|serum|kerastase",
);
// Those that some perfumes are called too: their line says so.
const ALSO_NAMES = /^(?:oil|powder|twist|discovery)$/;
// Not the perfumes that the same words name: the Gentleman of 1974 and that of
// 2017, "Boss Woman" and "Hugo Woman".
const SAME_WORDS = /^(?:givenchy\/givenchy-gentleman|hugo-boss\/boss-woman)\//;
const SET = /-geschenkset$/;
const REFILL = word("refills?|nachfuellung|recharge");
const NOT_THE_NAME = word(
  "vapo|spray|natural|refillable|nachfuellbar|travel|roll-on|alcohol-free|limited-edition|\\d+ml",
);

// Lines the other shops leave out of the name, besides every "collection".
const LINE = new RegExp(
  "^(?!private-|big-pony-)(?:.*-)?collection(?:-.*)?$|^(?:replica|les-legendaires|the-liquors|portraits|" +
    "les-royales-exclusives|the-alchemists-garden|le-vestiaire-des-parfums|les-confidentiels|" +
    "the-summer-edit|les-eaux-revees|verses-of-life|poetry-of-night|timeless-nomad)$",
);
const WRITTEN: [RegExp, string][] = [
  [/^(?:4711-)?acqua-colonia-4711/, "4711-acqua-colonia"],
  [/^donna-karan-ny-(?:dkny-)?/, "dkny-"],
  [/^giorgio-armani-emporio-/, "giorgio-armani-"],
  // For whom is kept: some have a women's perfume of the same name.
  [/^(giorgio-armani-(?:acqua-di-gio|code))-homme/, "$1-para-homem"],
  [/^gucci-flora-by-gucci-/, "gucci-flora-"],
  [/^goutal-/, "annick-goutal-"],
  [/^kilian-/, "kilian-paris-"],
  [/^montale-/, "montale-paris-"],
  [/^(yves-saint-laurent-y)-men/, "$1-para-homem"],
  [/^(yves-saint-laurent-y)(?=-eau-de)/, "$1-para-mulher"],
  [/^(carolina-herrera-212-vip)-men-black/, "$1-black"],
];

/** The perfume at an address, without its size and kind of bottle. An address
 * is the house, its line and the product: the last says it all. */
function nameOf(path: string): string | null {
  const [house, line, slug] = path.split("/");
  if (!slug || SAME_WORDS.test(path)) return null;
  const things = slug.split("-").filter((part) =>
    ALSO_NAMES.test(part) && line.split("-").includes(part)
  );
  const checked = slug.split("-").filter((part) => !things.includes(part));
  if (checked.join("-").search(OTHER_THINGS) >= 0) return null;
  let name = slug.replace(SET, "").replace(REFILL, "-")
    .replace(NOT_THE_NAME, "-");
  // An older bottle of the same perfume.
  if (!line.includes("classic")) name = name.replace(/-classic(?![a-z])/, "");
  name = name.replace(/-+/g, "-").replace(/^-|-$/g, "");
  for (const [theirs, ours] of STRENGTHS) name = name.replace(theirs, ours);
  if (LINE.test(line) && name.startsWith(`${house}-${line}-`)) {
    const rest = name.slice(house.length + line.length + 2);
    const forWhom = line === "the-mens-collection"
      ? "-para-homem"
      : line === "the-womens-collection"
      ? "-para-mulher"
      : "";
    if (rest.search(STRENGTH) !== 0) name = `${house}-${rest}${forWhom}`;
  }
  for (const [theirs, ours] of WRITTEN) name = name.replace(theirs, ours);
  return name;
}

function strengthOf(name: string): string | null {
  // "Le Parfum" may be the name, and an eau de parfum follows.
  const all = name.match(STRENGTH) ?? [];
  return all.find((strength) => strength.startsWith("eau-de-")) ?? all[0] ??
    (COLOGNE.test(name) ? "eau-de-cologne" : null);
}

/** One sitemap has every product, of all kinds. */
async function readList(get: Get, _start: number) {
  const xml = await get(SITEMAP);
  const products: ListedProduct[] = [];
  const sets: [string, string][] = [];
  // The strengths each perfume is sold in.
  const strengths = new Map<string, Set<string>>();
  const add = (path: string, name: string, kind = "") =>
    products.push({
      url: `${origin}/${path}.aspx`,
      name: `${name} ${kind}`.replaceAll("-", " ").trim(),
    });
  for (
    const [, path] of xml.matchAll(
      /<loc>\s*https:\/\/www\.easycosmetic\.de\/([^<]+)\.aspx\s*</g,
    )
  ) {
    const name = nameOf(path);
    if (!name) continue;
    if (SET.test(path)) {
      sets.push([path, name]);
      continue;
    }
    const strength = strengthOf(name);
    if (!strength) continue;
    const perfume = name.replace(new RegExp(`-${strength}$`), "");
    strengths.set(
      perfume,
      (strengths.get(perfume) ?? new Set()).add(strength),
    );
    add(
      path,
      name.includes(strength) ? name : `${name}-${strength}`,
      path.search(REFILL) >= 0 ? "refill" : "",
    );
  }
  // A set's address does not say its strength: only a perfume with a single
  // one leaves no doubt.
  for (const [path, name] of sets) {
    const [strength, ...others] = strengths.get(name) ?? [];
    if (strength && others.length === 0) {
      add(path, `${name}-${strength}`, "coffret");
    }
  }
  if (products.length === 0) throw new PageNotUnderstood("no products");
  return { products, next: null };
}

/** "- Eau de Toilette Spray (50 ml)", one on each line. */
function contentsOf(description: unknown): string | null {
  const items = [...textOf(description).matchAll(/^- (.+)$/gm)]
    .map(([, item]) => item.trim());
  return items.length > 1 ? items.join(" + ") : null;
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((item) =>
    ["Product", "ProductGroup"].includes(textOf(item["@type"]))
  );
  if (!product) throw new PageNotUnderstood("no product");
  const page = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  if (page !== url) throw new PageNotUnderstood(`the page of ${page}`);
  const path = url.slice(origin.length + 1, -".aspx".length);
  const isSet = SET.test(path);
  const sizes = product["@type"] === "ProductGroup"
    ? listOf(product.hasVariant)
    : [product];
  const offers = sizes.flatMap((size): ParsedOffer[] => {
    const [offer] = listOf(size.offers);
    const sku = String(size.sku ?? "");
    // A set has it in its name: "Terre d'Hermès 50 ml EdT Set mit ...".
    const ml = (textOf(size.size) || textOf(size.name))
      .match(/(?<![\d.,])(\d+) ?ml(?![a-z])/i)?.[1];
    if (!offer || !sku || (!ml && !isSet)) return [];
    return [{
      sku,
      gtin: gtinOf(size.gtin13),
      sizeMl: Number(ml) || null,
      offerType: isSet
        ? "gift_set"
        : path.search(REFILL) >= 0
        ? "refill"
        : "bottle",
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: isSet ? contentsOf(product.description) : null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return {
    brand: textOf(listOf(product.brand)[0]?.name),
    offers,
    moreUrls: [],
  };
}

export const easycosmetic: ShopAdapter = {
  id: "easycosmetic",
  origin,
  readList,
  parsePage,
};
