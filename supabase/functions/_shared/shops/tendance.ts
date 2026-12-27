import {
  centsOf,
  gtinOf,
  inStock,
  listOf,
  structuredData,
  textOf,
  withContents,
} from "../structured_data.ts";
import { familyOf } from "../families.ts";
import { offerTypeOf } from "../naming.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedOffer,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.tendance-parfums.com";
const SITEMAP = `${origin}/sitemap-pt.xml`;

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g");

const OTHER_THINGS = word(
  "leite|corporal|corpo|desodorizante|deodorant|gel|creme|balsamo|baume|locao|sabonete|oleo|huile|" +
    "vela|bougie|cabelos?|hair|serum|mascara|champo|shampoo|po|barbear|pos-barba|after-shave|" +
    "micelar|micellaire|demaquillante|dynamisante|jeunesse|tratamento|cuidado|soin|rosto|labios|" +
    "batom|miniaturas?|interieur|difusor|brume|bruma|bolsa|senteur|seringa|collection-cristal|" +
    "flacon-(?!coeur)[a-z]+|anti-idade|hidratante|nevoa|mist|espuma|mousse|douche|duche|geis|(?<!dent-de-)lait|" +
    "confit|viagem|travel|pochette|aquafitness|\\d+-gr",
);
const SET = word("coffret|cofre|conjunto");
const REFILL = word("recarga|recharge|refill");
const NOT_THE_NAME = word(
  "recarregavel|vapo|spray|vaporizador|vaporisateur|frasco|flacon-coeur|edicao-limitada|\\d+-?ml",
);
const STRENGTH = word(
  "eau-de-(?:parfum|toilette|cologne)|extrait-de-parfum|(?:le-)?parfum",
);
const SHORT: [RegExp, string][] = [
  [word("edp"), "eau-de-parfum"],
  [word("edt"), "eau-de-toilette"],
  [word("extrato-de-perfume"), "extrait-de-parfum"],
  [word("(?<=absolu-|elixir-)de-parfum"), "parfum"],
];

// How an address ends. A house that is not here is found too, only its name
// is written at the end.
const HOUSES = new Set(
  ("4711 afnan alyssa-ashley annayake antonio-banderas aramis ariana-grande armani azzaro balenciaga balmain " +
    "berdoues biotherm boucheron brioni britney-spears burberry cacharel calvin-klein carolina-herrera caron " +
    "cartier cerruti chanel chantal-thomass chloe clarins clinique coach courreges davidoff diesel dior " +
    "dolce-gabbana elie-saab elizabeth-arden emanuel-ungaro escada geoffrey-beene giorgio-beverly-hills givenchy " +
    "gres gucci guerlain guess guy-laroche hanae-mori hermes hugo-boss ikks issey-miyake jacomo jean-couturier " +
    "jean-patou jean-paul-gaultier kenzo lacoste lalique lancaster lancome lanvin lattafa lolita-lempicka " +
    "marc-jacobs michael-kors molyneux moncler montana montblanc mugler narciso-rodriguez nina-ricci " +
    "paloma-picasso parfum-d-empire paris-corner police prada rabanne ralph-lauren rasasi reminiscence repetto " +
    "rochas scherrer serge-lutens shiseido sisley storie-veneziane tabac-original tartine-et-chocolat tom-ford " +
    "valentino van-cleef-arpels versace viktor-rolf yves-saint-laurent zadig-voltaire")
    .split(" "),
);

// Addresses that leave out what their page says: null when what they say
// could be mistaken for another perfume.
const UNSAID: Record<string, string | null> = {
  "nina-le-parfum": "nina-le-parfum-nina-ricci",
  "ikks-for-kiss-edt": "for-a-kiss-eau-de-toilette-ikks",
  "coffret-terre-d-hermes-parfum": "coffret-terre-d-hermes-parfum-hermes",
  "coffret-mon-premier-parfum-lolita-lempicka":
    "coffret-mon-premier-parfum-eau-de-parfum-lolita-lempicka",
  "le-male-le-parfum-jean-paul-gaultier":
    "le-male-le-parfum-eau-de-parfum-jean-paul-gaultier",
  "le-parfum-intense-elie-saab": "le-parfum-intense-eau-de-parfum-elie-saab",
  "shalimar-souffle-de-parfum-guerlain":
    "shalimar-souffle-de-parfum-eau-de-parfum-guerlain",
  "born-in-roma-extradose-donna-valentino":
    "born-in-roma-donna-extradose-parfum-valentino",
  "coffret-perfume-goddess-burberry":
    "coffret-perfume-goddess-eau-de-parfum-burberry",
  "coffret-perfume-myslf-yves-saint-laurent":
    "coffret-perfume-myslf-eau-de-parfum-yves-saint-laurent",
  "coffret-light-blue-pour-homme-dolce-gabbana":
    "coffret-light-blue-pour-homme-eau-de-toilette-dolce-gabbana",
  // Parfums, by the shop's own numbers or titles; Boss Bottled Elixir by the
  // other shops.
  "boss-bottled-elixir-eau-de-parfum-hugo-boss":
    "boss-bottled-elixir-parfum-hugo-boss",
  "explorer-extreme-eau-de-parfum-montblanc":
    "explorer-extreme-parfum-montblanc",
  "legend-elixir-eau-de-parfum-montblanc": "legend-elixir-parfum-montblanc",
  "the-scent-her-elixir-eau-de-parfum-hugo-boss":
    "the-scent-her-elixir-parfum-hugo-boss",
  "h24-eau-de-parfum-e-recarga-hermes": "h24-eau-de-parfum-hermes",
  "h24-eau-de-toilette-e-a-sua-recarga-hermes": "h24-eau-de-toilette-hermes",
  "l-heure-bleue-coffret-eau-de-parfum-rouge-g-guerlain":
    "l-heure-bleue-coffret-eau-de-parfum-guerlain",
  "gentleman-society-sport-coffret-eau-de-parfum-100-ml-vaporizador-12-5-ml-givenchy":
    "gentleman-society-sport-coffret-eau-de-parfum-givenchy",
  "invictus-elixir-rabanne": "invictus-elixir-parfum-rabanne",
  "libre-leau-nue-yves-saint-laurent":
    "libre-leau-nue-parfum-yves-saint-laurent",
  "l-homme-ideal-cologne-forte-guerlain":
    "l-homme-ideal-cologne-forte-eau-de-parfum-guerlain",
  "light-blue-homme-eau-intense-dolce-gabbana":
    "light-blue-pour-homme-eau-intense-eau-de-parfum-dolce-gabbana",
  "ricci-ricci-eau-de-parfum-nina-ricci": null,
  "boss-man-eau-de-toilette-hugo-boss": null,
  "conjunto-aromatics-elixir-parfum-clinique": null,
};

// For whom is kept: some have a perfume of the same name for the others.
const WRITTEN: [RegExp, string][] = [
  [/^mugler-(.+)-mugler(?![a-z])/, "mugler-$1"],
  [/^(yves-saint-laurent-y)-men(?![a-z])/, "$1-para-homem"],
  [/^(yves-saint-laurent-y)-femme(?![a-z])/, "$1-para-mulher"],
  [/^(dolce-gabbana-light-blue)-femme(?![a-z])/, "$1-para-mulher"],
  [/^(gucci-guilty.*)(?<!-pour)-(?=(?:femme|homme)(?![a-z]))/, "$1-pour-"],
  [/^(hugo-boss-the-scent.*)-him(?![a-z])/, "$1-para-homem"],
  [/^(hugo-boss-the-scent.*)(?<!-for)-her(?![a-z])/, "$1-for-her"],
  [/^(burberry-weekend)-femme(?![a-z])/, "$1-pour-femme"],
  [/^(burberry-weekend)-homme(?![a-z])/, "$1-for-men"],
  [/^lacoste-eau-de-(?=lacoste-)/, ""],
];

const isSet = (slug: string) => slug.search(SET) >= 0;

/** The house and the name with its strength; null when it is no perfume.
 * An address is the name, the strength and the house. */
function nameOf(slug: string): { house: string; name: string } | null {
  if (slug.search(OTHER_THINGS) >= 0) return null;
  const words = SHORT.reduce(
    (text, [theirs, ours]) => text.replace(theirs, ours),
    slug,
  )
    // "coffret-perfume-fame": a box, not a strength.
    .replace(/^(?:coffret|cofre|conjunto)-(?:de-)?(?:perfume|parfum)-/, "")
    .replace(SET, "-").replace(REFILL, "-").replace(NOT_THE_NAME, "-")
    .replace(/-+/g, "-").replace(/^-|-$/g, "");
  const parts = words.split("-");
  for (let n = Math.min(4, parts.length - 1); n > 0; n--) {
    const house = parts.slice(-n).join("-");
    if (HOUSES.has(house)) {
      return { house: `${house}-`, name: parts.slice(0, -n).join("-") };
    }
  }
  return { house: "", name: words };
}

/** One sitemap has every product, of all kinds. */
async function readList(get: Get, _start: number) {
  const xml = await get(SITEMAP);
  const slugs = [...xml.matchAll(
    /<loc>https:\/\/www\.tendance-parfums\.com\/pt\/([^</]+)\.html</g,
  )].map(([, slug]) => slug);
  const found: { slug: string; full: string; strength?: string }[] = [];
  // The strengths each perfume has in bottles: most sets do not say theirs.
  const strengths = new Map<string, Set<string>>();
  for (const slug of slugs) {
    const known = slug in UNSAID ? UNSAID[slug] : slug;
    const read = known && nameOf(known);
    if (!read) continue;
    // "Le Parfum Intense Eau de Parfum": the last one is the strength.
    const strength = [...read.name.matchAll(STRENGTH)]
      .sort((a, b) => Number(/^eau/.test(a[0])) - Number(/^eau/.test(b[0])))
      .at(-1)?.[0];
    const full = read.house + read.name;
    found.push({ slug, full, strength });
    if (strength && !isSet(slug)) {
      const perfume = full.replace(`-${strength}`, "");
      const all = strengths.get(perfume) ?? new Set();
      strengths.set(perfume, all.add(strength));
    }
  }
  const products = found.flatMap(({ slug, full, strength }) => {
    const [only, ...others] = strengths.get(full) ?? [];
    const set = isSet(slug);
    const is = strength
      ? ""
      // Sets of what the shop has only as a parfum were of the eau de parfum.
      : set && only?.startsWith("eau") && !others.length
      ? only
      : null;
    if (is === null) return [];
    const name = WRITTEN.reduce(
      (text, [theirs, ours]) => text.replace(theirs, ours),
      full,
    );
    return [{
      url: `${origin}/pt/${slug}.html`,
      name: [name, is, set && "coffret"].filter(Boolean).join("-")
        .replaceAll("-", " "),
    }];
  });
  if (products.length === 0) throw new PageNotUnderstood("no products");
  return { products, next: null };
}

/** What a box holds is only in the page's own data, beside its number. */
function boxOf(html: string, sku: string): string | null {
  const at = html.indexOf(`\\"sku\\":\\"${sku}-`);
  const [, says] = at < 0 ? [] : html.slice(at, at + 400).match(
    /\\"contenance\\":\\"([^"\\]*\d ?ml[^"\\]*)\\"/,
  ) ??
    [];
  return says ?? null;
}

function parsePage(html: string, url: string): ParsedPage {
  const product = structuredData(html).find((item) =>
    ["Product", "ProductGroup"].includes(textOf(item["@type"]))
  );
  if (!product) throw new PageNotUnderstood("no product");
  if (textOf(product.url) !== url) {
    throw new PageNotUnderstood(`the page of ${textOf(product.url)}`);
  }
  const set = isSet(url);
  const sizes = product["@type"] === "ProductGroup"
    ? listOf(product.hasVariant)
    : [product];
  const offers = sizes.flatMap((size): ParsedOffer[] => {
    const [offer] = listOf(size.offers);
    const sku = textOf(size.sku);
    if (!offer || !sku) return [];
    const says = (set && boxOf(html, sku)) || textOf(size.size) ||
      boxOf(html, sku) || "";
    // Some pages of bottles sell one with its refill, at one price.
    const several = set || says.includes("+");
    const ml = says.match(/(?<![\d.,])(\d+) ?ml(?![a-z])/i)?.[1];
    if (!ml && !set) return [];
    return [{
      sku,
      gtin: gtinOf(size.gtin13),
      sizeMl: Number(ml) || null,
      offerType: several
        ? "gift_set"
        // A page of bottles has their refill too: "Recharge 200 ml".
        : says.toLowerCase().search(REFILL) >= 0
        ? "refill"
        : offerTypeOf(says.replace(/testeur/i, "tester")),
      priceCents: centsOf(offer.price, offer.priceCurrency),
      inStock: inStock(offer.availability),
      // "Vapo 100 ml + 2 pdts": the description may say which.
      contents: several && says && !/pdts/.test(says) ? says : null,
    }];
  });
  if (offers.length === 0) throw new PageNotUnderstood("no size");
  const family = familyOf(textOf(product.category));
  return {
    brand: textOf(listOf(product.brand)[0]?.name),
    offers: withContents(offers, product.description),
    moreUrls: [],
    ...(family ? { family } : {}),
  };
}

export const tendance: ShopAdapter = {
  id: "tendance",
  origin,
  readList,
  parsePage,
};
