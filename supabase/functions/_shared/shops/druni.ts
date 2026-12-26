import {
  centsOf,
  gtinOf,
  inStock,
  listOf,
  structuredData,
  textOf,
  withContents,
} from "../structured_data.ts";
import { offerTypeOf, slugOf } from "../naming.ts";
import {
  type Get,
  type ListedProduct,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.druni.pt";
const SITEMAP = `${origin}/media/sitemap/sitemap_pt.xml`;

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g");

// How an address ends: "-eau-de-parfum-intense-para-mulher". What ends in
// another way ("-perfume-para-cabelo", "-gel-de-banho") is no perfume.
const END = new RegExp(
  "-(?<strength>eau-(?:de-)?(?:parfum|perfume|toilette|cologne|colonia)|agua-(?:de-)?colonia|" +
    "extrait-de-parfum|extrato-de-perfume|(?:le-)?parfum|perfume)" +
    "(?<more>(?:-(?:intens[aeo]|extreme|elixir|infinissime|concentrada|masculin[ao]|feminin[ao]|recarregavel|refil|" +
    "vaporizador|spray|sem-aacutelcool|para|homem|homens|homme|hombre|mulher(?:es)?|femme|mujer|uniss?exo?|" +
    "infantil|criancas|menin[ao]s))*)$",
);
const OTHER_THINGS = word(
  "s[ei][mn]-perfume|body-(?:spray|mist)|bruma|locao-corporal|cabelo|hair|bebes?|(?<!cherry-)babys?|barra|mini|calendario|atomizador|dinterieur|deodorant|" +
    "gel|creme?|locion|locao|serum|oleo|aceite",
);

// Houses the addresses write in another way than the shop's own list.
const HOUSES: Record<string, string> = {
  "agatha-ruiz-prada": "agatha-ruiz-de-la-prada",
  "agua-sevilla": "agua-de-sevilla",
  "aire-sevilla": "aire-de-sevilla",
  "flor-mayo": "flor-de-mayo",
  "ganso": "el-ganso",
  "hugo": "hugo-boss",
  "moire": "moire",
  "molinard": "molinard",
  "no-4711": "4711",
  "oscar-renta": "oscar-de-la-renta",
  "pret-porter": "pret-a-porter",
  "sence-beauty": "sence-beauty",
};

/** What the names say besides the name. */
const NOT_THE_NAME = word(
  "[ep][tpcf]-\\d+(?:-?ml)?|\\d+-?ml|ed[tp]|ep|eau-(?:de-)?(?:parfum|toilette)|recargable|refillable|" +
    "edicion-limitada|limited-edition|infantil",
);
const AT_ITS_END = /-(?:new|30|50|60|75|80|90|100|120|125|150|200)$/;
const SET = word(
  "estuche|cofre|set|neceser|pack|bolso|mochila|bandolera|canastilla|happy-box",
);
const REFILL = word("recar(?:ga|regue)?|refill?|recharge(?=-pour-)");
// The shop calls some of them "eau de parfum" too.
const PARFUM: [RegExp, string][] = [
  [/-(?:parfum-elixir|elixir-parfum)$/, "-elixir"],
  [/(?<!-le)-parfum(-intense)?$/, "$1"],
  [/-(?:le-)?parfum-for-(him|her)$/, "-for-$1"],
];

/** Names the shop writes in its own way, with the house in front. */
const WRITTEN: [RegExp, string][] = [
  [/^(gucci-.*guilty)-man(?![a-z])/, "$1-pour-homme"],
  [/^(dolce-gabbana-.*by)-dg(?![a-z])/, "$1-dolce-gabbana"],
  [/^lancome-vie-est-belle/, "lancome-la-vie-est-belle"],
  [/^hugo-boss-(?:boss-)?scent/, "hugo-boss-boss-the-scent"],
  [
    /^(calvin-klein-eternity|burberry|dolce-gabbana-the-one)-men(?![a-z])/,
    "$1-for-men",
  ],
  [/^(marc-jacobs-daisy(?:-wild)?)-so(?![a-z])/, "$1-eau-so"],
  [/^(bvlgari)-((?:glacial|rain|wood)-essence)/, "$1-man-$2"],
];

/** Addresses that leave out what their page says. */
const UNSAID: Record<string, string> = {
  "scandal-jean-paul-gaultier-eau-parfum-intense-mulher":
    "scandal-le-parfum-jean-paul-gaultier-eau-parfum-intense-mulher",
};

/** The product in the words parseName() knows: null when it is no perfume.
 * An address is the name, the house, the strength and for whom. */
function nameOf(slug: string, houses: Set<string>): string | null {
  const end = slug.match(END);
  if (!end?.groups || slug.search(OTHER_THINGS) >= 0) return null;
  const { strength, more } = end.groups;
  // "perfume" is a parfum, but not in a child's box.
  if (strength === "perfume" && /infantil/.test(more)) return null;
  const words = slug.slice(0, end.index).replace(REFILL, "-")
    .split("-").filter(Boolean);
  let house = "";
  for (let n = Math.min(5, words.length - 1); n > 0 && !house; n--) {
    const last = words.slice(-n).join("-");
    house = HOUSES[last] ?? (houses.has(last) ? last : "");
    if (house) words.splice(-n);
  }
  let name = `-${words.join("-")}`.replace(SET, "-").replace(NOT_THE_NAME, "-")
    .replace(/-+/g, "-").replace(/-$/, "").replace(AT_ITS_END, "")
    .replace("-parfum-deau", "-deau");
  let is = strength.replaceAll("-", " ").replace(/^perfume$/, "parfum")
    .replace("extrato de perfume", "extrait de parfum");
  let extra = more.match(/intens|extreme|elixir|infinissime/)?.[0] ?? "";
  if (extra === "intens") extra = "intense";
  if (name.includes(extra)) extra = "";
  if (is.startsWith("extrait")) name = name.replace(/-extrait$/, "");
  const parfum = PARFUM.find(([pattern]) => pattern.test(name));
  // "Le Parfum" alone is the name of Elie Saab's.
  const rest = parfum && name.replace(...parfum);
  if (rest && slugOf(rest) !== house) {
    [name, is, extra] = [rest, "parfum", ""];
  }
  const whom = /home[mn]|homme|hombre|masculin/.test(more)
    ? "homem"
    : /mulher|femme|mujer|feminin/.test(more)
    ? "mulher"
    : "";
  if (house === "valentino" && whom) {
    // "Born in Roma" is two perfumes.
    name = name.replace(/^(-born-in-roma.*)-(?:uomo|donna)(?![a-z])/, "$1")
      .replace(
        /^-born-in-roma/,
        whom === "homem" ? "-uomo-born-in-roma" : "-donna-born-in-roma",
      );
  }
  const written = WRITTEN.reduce(
    (text, [theirs, ours]) => text.replace(theirs, ours),
    `${house}${name}`.replace(/^-/, ""),
  );
  return [
    written,
    extra,
    is,
    slug.search(SET) >= 0
      ? "coffret"
      : slug.search(REFILL) >= 0
      ? "refill"
      : "",
    whom && `para ${whom}`,
  ].join(" ").replace(/[\s-]+/g, " ").trim();
}

/** One sitemap has every product, of all kinds, and the houses. */
async function readList(get: Get, _start: number) {
  const xml = await get(SITEMAP);
  const paths = [...xml.matchAll(/<loc>https:\/\/www\.druni\.pt\/([^<]+)</g)]
    .map(([, path]) => path);
  const houses = new Set(
    paths.flatMap((path) => path.match(/^marcas\/([^/]+)$/)?.[1] ?? []),
  );
  const products = new Map<string, ListedProduct>();
  for (const path of paths) {
    const name = path.includes("/")
      ? null
      : nameOf(UNSAID[path] ?? path, houses);
    if (name) products.set(path, { url: `${origin}/${path}`, name });
  }
  if (products.size === 0) throw new PageNotUnderstood("no products");
  return { products: [...products.values()], next: null };
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((item) =>
    ["Product", "ProductGroup"].includes(textOf(item["@type"]))
  );
  if (!product) throw new PageNotUnderstood("no product");
  if (textOf(product.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  const slug = url.slice(origin.length + 1);
  const isSet = slug.search(SET) >= 0;
  const sizes = product["@type"] === "ProductGroup"
    ? listOf(product.hasVariant)
    : [product];
  // With a single size, only the title has it: "Very Irresistible | 80ML".
  const shown = sizes.length > 1
    ? undefined
    : html.match(/<h1[\s\S]{0,1500}?class="value\s*"\s*>\s*(\d+ ?ml)\s*</i)
      ?.[1];
  const offers = sizes.flatMap((size): ParsedOffer[] => {
    const [offer] = listOf(size.offers);
    const sku = textOf(size.sku);
    if (!offer || !sku) return [];
    const name = textOf(size.name);
    const ml = (textOf(size.drn_format_size) || shown || name)
      .match(/(?<![\d.,])(\d+) ?ml(?![a-z])/i)?.[1];
    if (!ml && !isSet) return [];
    return [{
      sku,
      gtin: gtinOf(size.gtin13),
      sizeMl: Number(ml) || null,
      offerType: isSet
        ? "gift_set"
        : slug.search(REFILL) >= 0
        ? "refill"
        : offerTypeOf(name),
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      contents: null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  return {
    brand: textOf(listOf(product.brand)[0]?.name),
    offers: withContents(offers, product.description),
    moreUrls: [],
  };
}

export const druni: ShopAdapter = {
  id: "druni",
  origin,
  readList,
  parsePage,
};
