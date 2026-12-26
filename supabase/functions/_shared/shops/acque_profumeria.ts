import { familyIn } from "../families.ts";
import { decodeEntities } from "../html.ts";
import { parseName, sameHouse, squash } from "../naming.ts";
import {
  centsOf,
  gtinOf,
  inStock,
  isObject,
  listOf,
  structuredData,
  textOf,
} from "../structured_data.ts";
import type { OfferType } from "../types.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";
import { NOT_PERFUME } from "./che_profumo.ts";

const origin = "https://acqueprofumeria.it";

// A product is a perfume, "Versace Eros Eau de Toilette 100 ml – Profumo Uomo
// Fougère", and its sizes: "100 ML (PROMO/SENZA SCATOLA)", or no word at all
// when there is only one.
const SIZE = /(?<![\d.,])(\d+)\s?ml\b/i;
const SIZES = new RegExp(SIZE, "gi");
const CONCENTRATION =
  /(?<!\p{L})(?:eau\s+de\s+(?:parfum|toilette|cologne)|agua\s+de\s+colonia|extrait\s+de\s+parfum|parfum)(?!\p{L})/giu;
const FOR_WHOM = /\b(?:(?:da|per)\s+)?(?:uomo|donna|unisex)\b/gi;
/** Of the bottle or the box, not of the perfume. */
const FORMAT =
  /\b(?:ricaricabile|ricarica|refill|cofanetto|splash|vaporizzatore|spray)\b/gi;

const SET = /\bcofanetto\b|\bset\s+regalo\b|\+/i;
const REFILL = /\bricaric(?:a|he)\b|\brefill\b/i;
// "Scartato", unwrapped: the page of one says "questo articolo è un tester".
const NO_BOX =
  /\btester\b|\bsen[sz]a\s+(?:la\s+)?scat\w+|\bno\s+scatol[ao]\b|\bscartat[oa]\b|\bpriv[oi]\s+di\s+scatola\b/i;
const NO_CAP =
  /\b(?:senza|no|manca\s+inoltre\s+il|priv[oi]\s+di)\s+tappo\b|\bno\s+cap\b/i;
/** A label with nothing more to say than its size: "90 ml", "90ml
 * (RIFILLABLE)", or a new box that was opened, "(SENZA CELLOPHANE)". */
const PLAIN =
  /^\W*(?:(?:promo\W+)?(?:senza|no)\s+cel+ophan+e|r[ie]fillable|ricaricabile)?\W*$/i;
const SAMPLE = /miniatur|campioncin/i;
const SEVERAL_SMALL = /\d\s*x\s*\d/i;
/** Bottles from years ago; "fascino vintage" is only a style. */
const OLD = /\bprodotto\s+vintage\b|\bedizione:?\s+(?:limitata\s+)?vintage\b/i;
const SMALLEST_ML = 10;
/** No title is this long. */
const LONGEST_TITLE = 300;

/** What a label says is for sale. */
export interface Sold {
  sizeMl: number | null;
  offerType: OfferType;
  /** What a set holds, or that a bottle has no cap. */
  contents: string | null;
}

export interface ReadProduct {
  /** "" when nobody says it. */
  brand: string;
  /** In the words parseName() knows, without the type. */
  name: string;
  /** One for each label, null for what is left out. */
  offers: (Sold | null)[];
}

const oneLine = (text: string) =>
  decodeEntities(text).replace(/\s+/g, " ").trim();

/** Null when it is no perfume, or nothing of it is a new, full bottle or a
 * set with one. `text` is the shop's description, `labels` its sizes. */
export function readProduct(
  title: string,
  vendor: string,
  text: string,
  labels: string[],
): ReadProduct | null {
  if (title.length > LONGEST_TITLE) return null;
  // Before the dash the perfume, after it what it is like.
  const [head] = title.split(" – ");
  const concentration = [...head.matchAll(CONCENTRATION)].at(-1);
  if (!concentration || SEVERAL_SMALL.test(title) || SAMPLE.test(title)) {
    return null;
  }
  const set = SET.test(title);
  if (
    /\bvintage\b/i.test(title) || OLD.test(text) ||
    (!set && NOT_PERFUME.test(head))
  ) {
    return null;
  }

  const split = concentration.index + concentration[0].length;
  // "L'Eau de Parfum Naturelle", "Elixir de Parfum".
  const before = head.slice(0, concentration.index).replace(
    /(?:\bl['’]|\sde)\s*$/i,
    "",
  )
    .replace(SIZES, " ").replace(FORMAT, " ");
  // Of what follows, "Intense" and the like are the name's.
  const version = head.slice(split).split(" - ")[0].split("+")[0]
    .replace(SIZES, " ").replace(FORMAT, " ").replace(FOR_WHOM, " ")
    .replace(/\d+/g, " ");
  const said = `${title.slice(split)} `;
  const him = /\buomo\b/i, her = /\bdonna\b/i;
  const forWhom = him.test(said) || her.test(said) || /\bunisex\b/i.test(said)
    ? said
    : [...text.matchAll(
      /(?:genere:\s*|profumo\s+(?:da\s+)?|parfum\s+da\s+)(uomo|donna)/gi,
    )].map(([, who]) => who).join(" ");
  const house = houseOf(before, vendor, text);
  const name = [
    house.name,
    concentration[0],
    version,
    him.test(forWhom) && !her.test(forWhom) ? "para homem" : "",
    her.test(forWhom) && !him.test(forWhom) ? "para mulher" : "",
  ].join(" ").replace(/\s+/g, " ").trim();
  const perfume = parseName(name);
  if (!perfume) return null;
  // The text may say another concentration than the title: neither is sure.
  const other = text.match(
    /concentrazione:\s*(eau\s+de\s+(?:parfum|toilette|cologne)|(?:extrait\s+de\s+)?parfum)/i,
  );
  if (
    other && parseName(`x ${other[1]}`)?.concentration !== perfume.concentration
  ) return null;

  const offers = labels.map((label) =>
    readLabel(label, labels.length === 1, title, head, text)
  );
  return offers.some((offer) => offer)
    ? { brand: house.brand, name, offers }
    : null;
}

function readLabel(
  label: string,
  only: boolean,
  title: string,
  head: string,
  text: string,
): Sold | null {
  if (SAMPLE.test(label)) return null;
  const sizeIn = (from: string) => {
    const sizes = new Set([...from.matchAll(SIZES)].map(([, ml]) => +ml));
    return sizes.size === 1 ? [...sizes][0] : null;
  };
  const own = label.match(SIZE);
  if (SET.test(title) || label.includes("+")) {
    const bottle = own ?? head.match(SIZE);
    const more = (label.includes("+") ? label : head).split("+").slice(1);
    return {
      sizeMl: bottle ? Number(bottle[1]) : null,
      offerType: "gift_set",
      contents: more.length > 0
        ? [bottle?.[0] ?? "", ...more].map((item) => item.trim())
          .filter(Boolean).join(" + ")
        : title.match(/ – .*?\bcon\s+(.+)$/i)?.[1] ?? null,
    };
  }

  // One size may be said three times; they must agree. Of several, only the
  // label says which it is.
  const written = text.match(/formato:\s*(\d+)\s?ml/i);
  const sizes = new Set(
    [
      own ? Number(own[1]) : null,
      only ? sizeIn(title) : null,
      only && written ? Number(written[1]) : null,
    ].filter((size) => size !== null),
  );
  const [sizeMl] = sizes;
  if (sizes.size !== 1 || sizeMl < SMALLEST_ML) return null;

  const words = label.replace(SIZE, " ").replace(/^\s*\d+/, " ");
  if (REFILL.test(words) || (only && REFILL.test(head))) {
    return { sizeMl, offerType: "refill", contents: null };
  }
  const noBox = NO_BOX.test(words);
  if (!noBox && !PLAIN.test(words)) return null;
  // The text is about all the sizes: only alone is it surely this one's.
  const noCap = NO_CAP.test(text) && (only || noBox);
  return {
    sizeMl,
    offerType: noBox || noCap || (only && NO_BOX.test(text))
      ? "tester"
      : "bottle",
    contents: noCap ? "no cap" : null,
  };
}

/** The house, and the name with it in front, as the other shops write them. */
function houseOf(
  title: string,
  vendor: string,
  text: string,
): { brand: string; name: string } {
  const name = title.trim().replace(/^christian\s+dior\b/i, "Dior")
    .replace(/^armani\s+emporio\b/i, "Emporio Armani")
    .replace(/\$(?=\w)/g, "S").replace(/^mont\s+blanc\b/i, "Montblanc").replace(
      /^liu-?jo\b/i,
      "Liu Jo",
    )
    .replace(/^(?=terre\s+d['’]herm[eè]s)/i, "Hermès ");
  // On some products the shop puts itself; their text may know better.
  const house = /^mancera\b/i.test(name)
    ? "Mancera"
    : /^acque profumeria$/i.test(vendor)
    ? text.match(/marca:\s*(.{2,40}?)\s*concentrazione:/i)?.[1] ?? ""
    : vendor;
  if (!house) return { brand: "", name };
  const words = name.split(/\s+/);
  // "Armani Privé" of Giorgio Armani, "Nabeel Oud" of Nabeel Parfums.
  for (let n = words.length; n > 0; n--) {
    const begins = words.slice(0, n).join(" ");
    if (squash(begins).length < 2) continue;
    if (sameHouse(house, begins)) return { brand: house, name };
    if (squash(house).startsWith(squash(begins))) {
      return { brand: begins, name };
    }
  }
  return { brand: house, name: `${house} ${name}` };
}

function parsePage(html: string, url: string): ParsedPage {
  // The page describes it twice; only this one names the sizes.
  const product = structuredData(html).find((d) =>
    d["@type"] === "Product" && d["@id"] === url
  );
  const offers = listOf(product?.offers);
  if (!product || offers.length === 0) {
    throw new PageNotUnderstood("no product");
  }
  const title = oneLine(textOf(product.name));
  const read = readProduct(
    title,
    isObject(product.brand) ? oneLine(textOf(product.brand.name)) : "",
    oneLine(textOf(product.description)),
    offers.map((offer) => oneLine(textOf(offer.name))),
  );
  if (!read) throw new PageNotUnderstood(`not a new perfume: ${title}`);
  const sold = offers.flatMap((offer, i) => {
    const sku = textOf(offer.url).match(/[?&]variant=(\d+)$/)?.[1];
    if (!sku) throw new PageNotUnderstood("a size without a reference");
    const what = read.offers[i];
    return what
      ? [{
        sku,
        gtin: gtinOf(offer.gtin13) ?? gtinOf(offer.gtin12),
        ...what,
        priceCents: centsOf(offer.price, offer.priceCurrency),
        inStock: inStock(offer.availability),
      }]
      : [];
  });
  // The shop repeats one size's barcode on the others.
  const shared = (gtin: string | null) =>
    new Set(sold.filter((o) => o.gtin === gtin).map((o) => o.sizeMl)).size > 1;
  return {
    brand: read.brand,
    offers: sold.map((o) => shared(o.gtin) ? { ...o, gtin: null } : o),
    moreUrls: [],
  };
}

const LISTED_AS: Record<OfferType, string> = {
  bottle: "",
  tester: "tester",
  gift_set: "coffret",
  refill: "refill",
};

// Where a line begins, with a colon or without; not within a sentence.
const FAMILY = /(?:^|\|)[^\p{L}|]*famiglia olfattiva/iu;

// The shop's own list, 250 products a page, cosmetics included: it says what
// each size is and whether it is in stock.
async function readList(get: Get, start: number) {
  const body = await get(
    `${origin}/products.json?limit=250&page=${start + 1}`,
  );
  let listed: unknown;
  try {
    listed = JSON.parse(body).products;
  } catch {
    throw new PageNotUnderstood("broken JSON");
  }
  if (!Array.isArray(listed)) throw new PageNotUnderstood("no products");
  const products = listOf(listed).flatMap((product) => {
    const variants = listOf(product.variants);
    const handle = textOf(product.handle);
    const read = readProduct(
      oneLine(textOf(product.title)),
      oneLine(textOf(product.vendor)),
      oneLine(textOf(product.body_html).replace(/<[^>]+>/g, " ")),
      variants.map((variant) =>
        oneLine(textOf(variant.title)).replace(/^default title$/i, "")
      ),
    );
    const first = read?.offers.find((offer, i) =>
      offer && variants[i].available === true
    );
    return handle && read && first
      ? [{
        url: `${origin}/products/${handle}`,
        name: `${read.name} ${LISTED_AS[first.offerType]}`.trim(),
        ...familyIn(textOf(product.body_html), FAMILY),
      }]
      : [];
  });
  return { products, next: listed.length ? start + 1 : null };
}

export const acqueProfumeria: ShopAdapter = {
  id: "acque",
  origin,
  readList,
  parsePage,
};
