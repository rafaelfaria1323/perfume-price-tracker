// Reads a product's name, mostly its address ("carolina-herrera-coffret-good-
// girl-blush-eau-de-parfum-152472"), into the perfume it is about. The shops'
// lists give little else, and reading every page to find out would be
// thousands of requests.
import type {
  Concentration,
  Gender,
  OfferType,
  ParsedName,
  ShopId,
} from "./types.ts";

/** Lower case, no accents, words joined by single hyphens. */
export function slugOf(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const word = (pattern: string) =>
  new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g");
const has = (slug: string, pattern: RegExp) => slug.search(pattern) >= 0;

const TESTER = word("testers?|sem-caixa|sin-caja");
const GIFT_SET = word(
  "coffrets?|estojos?(-de-(presente|oferta))?|cofres?|conjuntos?|estuches?|gift-sets?|" +
    "caixa-de-(oferta|brinde)|set-de-regalo",
);
// What the set is for, left once the word for a set is gone.
const SET_WORDS = word(
  "((em|de|para)-)*(oferta|presente|regalo)(-de-(ferias|primavera))?|de-natal|(para-)?(o-)?dia-do-pai",
);
const REFILL = word("recargas?|ricariche|ricarica|refil|refills?|reffils?");

export function offerTypeOf(text: string): OfferType {
  const slug = slugOf(text);
  if (has(slug, TESTER)) return "tester";
  if (has(slug, GIFT_SET)) return "gift_set";
  if (has(slug, REFILL)) return "refill";
  return "bottle";
}

// The first that matches wins; `keep` stays in the name, because an extrait
// and a parfum of one perfume are different products.
const CONCENTRATIONS: { pattern: RegExp; is: Concentration; keep?: string }[] =
  [
    { pattern: word("eau-(de-)?(parfum|perfume)|edp"), is: "eau de parfum" },
    { pattern: word("eau-(de-)?toilette|edt"), is: "eau de toilette" },
    {
      pattern: word("(eau|aguas?)-(de-)?(cologne|colonia)|edc"),
      is: "eau de cologne",
    },
    { pattern: word("extrait(-de-parfum)?"), is: "parfum", keep: "extrait" },
    { pattern: word("(le-)?parfum"), is: "parfum" },
  ];
// Words that name a perfume only in the right company: soap, mouthwash and
// lipstick are called "elixir" too.
const COLONIA = word("colonia");
const ELIXIR = word("elixir");
const ELIXIR_BRANDS = word(
  "dior|yves-saint-laurent|dolce-gabbana|dolceandgabbana|rabanne|armani|jean-paul-gaultier|" +
    "carolina-herrera|valentino|burberry|givenchy|azzaro|montblanc|parfums-de-marly",
);

const NOT_PERFUME = word(
  "desodorizantes?|deodorant|stick|gel|cremes?|creme|locao|leite|champo|sabonetes?|velas?|corporal|" +
    "body|cabelo|hair|oleo|l?huile|bucal|boca|batom|barba|cheveux|solide|banho|duche|balm|serum|maquilhagem",
);

const FOR_HIM = word("para-ele|homem|homens|hombre|masculino");
const FOR_HER = word("para-ela|mulher|mulheres|mujer|feminino");
const GENDER_AND_FORMAT = word(
  "para-(ele|ela)|para|homem|homens|mulher|mulheres|hombre|mujer|masculino|feminino|perfume|" +
    "unisex|unisexo|unissexo?|\\d+-?ml|vap|spray|vaporizador|recarregave(l|is)|refillable",
);
// One brand or name, several spellings; search_perfumes() knows them too.
const SPELLINGS: [RegExp, string][] = [
  [word("dolceandgabbana"), "dolce-gabbana"],
  [word("(giorgio|emporio)-armani"), "armani"],
  [word("paco-rabanne"), "rabanne"],
  [word("one-million"), "1-million"],
  // Words said twice count once; these are other perfumes than "Bang", "Noir"
  // and "Juicy Couture".
  [word("bang-bang"), "bangbang"],
  [word("noir-de-noir"), "noirdenoir"],
  [word("couture-couture-couture"), "couture-couturecouture"],
  // Two perfumes of the house Margot & Tita.
  [word("secrets-de-margot"), "secretsdemargot"],
  [word("secrets-de-tita"), "secretsdetita"],
  [word("bulgari"), "bvlgari"],
  [word("thierry-mugler"), "mugler"],
  [word("mont-blanc"), "montblanc"],
  [word("kilian-paris"), "kilian"],
  // Druni's sets.
  [word("hermes-terre(?!-d-?hermes)"), "hermes-terre-dhermes"],
  [word("yves-saint-laurent-ysl|yves-st-laurent(-ysl)?"), "yves-saint-laurent"],
];
// "the" is not one: The Icon, for him, is not Icon, for her.
const FILLER = new Set(
  "de da do di du la le les of and e parfums".split(" "),
);
// "For Men", "pour Homme" and a "Man" at the end say one thing, except where
// little else is left: Versace Man is not Versace pour Homme. So the house and
// two words more are needed, or one after these houses.
const SAYS_HIM =
  /-(?:(?:for|pour)-(?:men|man|him|homme)(?![a-z0-9])|(?:homme|men|man|uomo)$)/;
const SAYS_HER =
  /-(?:(?:for|pour)-(?:women|woman|her|femme)(?![a-z0-9])|(?:femme|women|woman|donna)$)/;
const HOUSES_OF_ONE_WORD = new Set(
  ("armaf armani azzaro boucheron burberry cerruti dsquared2 givenchy gucci guess kenzo lacoste " +
    "lanvin lattafa montblanc prada rabanne valentino versace").split(" "),
);
const LOWER_IN_TITLES = new Set([
  "de",
  "da",
  "do",
  "di",
  "la",
  "le",
  "les",
  "and",
  "pour",
  "of",
]);

/** "carolina-herrera-carolina-herrera-ch" -> "carolina-herrera-ch". */
function withoutRepeatedBrand(words: string[]): string[] {
  for (let n = Math.min(4, Math.floor(words.length / 2)); n > 0; n--) {
    // The house is called Miu Miu.
    if (n === 1 && words[0] === "miu") continue;
    if (words.slice(0, n).join() === words.slice(n, 2 * n).join()) {
      return withoutRepeatedBrand(words.slice(n));
    }
  }
  return words;
}

// "Hugo Boss" and its "Boss Bottled"; the migration of the same day cleaned
// the names saved before. The match key counts a word once anyway.
const HOUSE_THEN_ITS_LAST_WORD =
  /^((?:hugo|jean-paul|laura|roberto|elizabeth|cerruti|lolita|karl|ted|emanuel|salvatore|philipp|pepe|carolina|women-s)-([a-z0-9]+))-\2(?![a-z0-9])/;
// Unlike "Amor Amor", never a name said twice.
const SAID_TWICE =
  /(?<![a-z0-9])(intense|elixir|extreme|homme|uomo|absolute)-\1(?![a-z0-9])/g;

/** The shops whose addresses name the product. */
const LISTED_AS: Partial<Record<ShopId, RegExp>> = {
  primor: /\/([^/]+)-\d+\.html$/,
  pc: /\/([^/]+)\/\d+M?\.html$/,
};

/** The perfume a product address is about, or null when it is not a perfume. */
export function parseAddress(shop: ShopId, url: string): ParsedName | null {
  const address = URL.canParse(url)
    ? decodeURIComponentSafely(new URL(url).pathname)
    : "";
  const listed = LISTED_AS[shop] && address.match(LISTED_AS[shop]);
  return listed ? parseName(listed[1]) : null;
}

/** The perfume a product's name is about, or null when it is not a perfume. */
export function parseName(written: string): ParsedName | null {
  let slug = slugOf(written);
  const offerType = offerTypeOf(slug);

  let concentration: Concentration | null = null;
  for (const { pattern, is, keep } of CONCENTRATIONS) {
    if (!has(slug, pattern)) continue;
    concentration = is;
    slug = slug.replace(pattern, keep ?? "-");
    break;
  }
  if (!concentration && has(slug, COLONIA)) concentration = "eau de cologne";
  if (!concentration && has(slug, ELIXIR) && has(slug, ELIXIR_BRANDS)) {
    concentration = "elixir";
    slug = slug.replace(ELIXIR, "-");
  }
  // A set may well hold a shower gel.
  if (!concentration || (offerType !== "gift_set" && has(slug, NOT_PERFUME))) {
    return null;
  }

  const [him, her] = [has(slug, FOR_HIM), has(slug, FOR_HER)];
  const filed: Gender = him === her ? "" : him ? "m" : "w";
  for (const pattern of [TESTER, GIFT_SET, REFILL]) {
    slug = slug.replace(pattern, "-");
  }
  slug = slugOf(slug);
  if (offerType === "gift_set") slug = slugOf(slug.replace(SET_WORDS, "-"));
  slug = slug.replace(GENDER_AND_FORMAT, "-");
  for (const [pattern, brand] of SPELLINGS) slug = slug.replace(pattern, brand);
  // "l-interdit" and "j-adore" are written "linterdit" and "jadore" elsewhere;
  // the extrait of "Mangomina D" is no such word.
  slug = slugOf(slug).replace(
    /(?<![a-z0-9])([ldj])-(?!extrait(?![a-z]))(?=[a-z])/g,
    "$1",
  );

  const words = withoutRepeatedBrand(slug.split("-").filter(Boolean)).join("-")
    .replace(HOUSE_THEN_ITS_LAST_WORD, "$1").replace(SAID_TWICE, "$1")
    .split("-").filter(Boolean);
  const { matchKey, gender } = keyOf(words.join("-"), filed);
  if (!matchKey) return null;
  const title = words
    .map((w, i) =>
      i > 0 && LOWER_IN_TITLES.has(w) ? w : w[0].toUpperCase() + w.slice(1)
    )
    .join(" ");
  return { title, matchKey, gender, concentration, offerType };
}

const HOUSES_OF_THREE =
  /^(jean-paul-gaultier|yves-saint-laurent|van-cleef-arpels|comme-des-garcons|jean-louis-scherrer|agatha-ruiz)-/;

/** What tells a perfume from the others, and whom it is for. "|m" and "|w" end
 * the key of a name that says it: save_catalogue() then joins it only with one
 * its shop files under the same. The names saved before had the same rules in
 * the migration 20270116000001_one_name.sql. */
function keyOf(
  name: string,
  filed: Gender,
): { matchKey: string; gender: Gender } {
  const wordsOf = (slug: string) =>
    [
      ...new Set(
        // "Ralph's" is written "ralph-s" too, and "La La" and
        // "Le Parfum" are names.
        slug.replace(/(?<=[a-z]{2})-([st])(?![a-z0-9])/g, "$1")
          .replace(/(?<![a-z0-9])(la-la|le-parfum)(?![a-z0-9])/g, "$1=")
          .split(/-(?!la=|parfum=)/),
      ),
    ].filter((w) => w && !FILLER.has(w)).sort();

  const [him, her] = [SAYS_HIM.test(name), SAYS_HER.test(name)];
  const says: Gender = him === her ? "" : him ? "m" : "w";
  if (!says || (filed && filed !== says)) {
    return { matchKey: wordsOf(name).join(" "), gender: filed };
  }
  const rest = wordsOf(name.replace(him ? SAYS_HIM : SAYS_HER, ""));
  const enough = HOUSES_OF_ONE_WORD.has(name.split("-")[0])
    ? 2
    : HOUSES_OF_THREE.test(name)
    ? 4
    : 3;
  if (rest.length >= enough) {
    return { matchKey: `${rest.join(" ")}|${says}`, gender: says };
  }
  const short = name.replace(/-(?:for-)?(wo)?m[ae]n$/, "-$1men")
    .replace(/-pour-(homme|femme)$/, "-$1");
  return { matchKey: wordsOf(short).join(" "), gender: says };
}

/** Text without accents, capitals, spaces or punctuation, to compare names. */
export const squash = (text: string): string =>
  slugOf(text).replaceAll("-", "");

/** "Giorgio Armani" and "Armani" are one house. */
export function sameHouse(a: string, b: string): boolean {
  const [x, y] = [squash(a), squash(b)];
  return x !== "" && y !== "" && (x.endsWith(y) || y.endsWith(x));
}

/** Splits a title once a page has told the brand; brand "" when it does not fit. */
export function brandAndName(
  title: string,
  brand: string,
): { brand: string; name: string } {
  const words = title.split(" ");
  const begins = (n: number) => words.slice(0, n).join(" ");
  const lengths = words.slice(1).map((_, i) => i + 1);
  // The whole house first: "Rocco" alone already ends "Rocco Barocco".
  const n = ["", squash(title)].includes(squash(brand))
    ? undefined
    : lengths.find((n) => squash(begins(n)).endsWith(squash(brand))) ??
      lengths.find((n) => sameHouse(brand, begins(n)));
  if (n === undefined) return { brand: "", name: title };
  const name = words.slice(n).join(" ");
  // One shop shouts its brands.
  const written = brand === brand.toUpperCase()
    ? brand.toLowerCase().replace(
      /(?<!\p{L})\p{L}/gu,
      (letter) => letter.toUpperCase(),
    )
    : brand;
  return { brand: written, name: name[0].toUpperCase() + name.slice(1) };
}

function decodeURIComponentSafely(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
