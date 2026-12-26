import { decodeEntities } from "../html.ts";
import { centsOf } from "../structured_data.ts";
import type { OfferType } from "../types.ts";
import {
  type Get,
  PageNotUnderstood,
  type ParsedPage,
  type ShopAdapter,
} from "./adapter.ts";

const origin = "https://www.almacendeperfumesoutlet.com";

// A product is one bottle and its title says it all: "H B Bottled edt 50 ml *
// SIN CAJA". The asterisk is a tester: every page explains it.
const SIZE = /(?<!\d|\d[.,])(\d+)\s?ml?\b/gi;
const SMALLEST_ML = 10;
const CONCENTRATION = /\b(?:eau de parfum|eau de toilette|ed[ptc]|parfum)\b/i;
const TESTER = /\*|\bsin (?:caja|tap[oó]n)\b|\bs\/c\b/i;
const NO_CAP = /\bsin tap[oó]n\b/i;
/** Several for one price, a sample, an old bottle: not like the others. */
const NOT_LIKE_THE_OTHERS =
  /\bun(?:id|d|idades)\b|\d\s*x\s*\d|\bvial(?:es)?\b|\blote\b|\bformato antiguo\b/i;
// Between two concentrations: neither would be true.
const UNKNOWN_CONCENTRATION = /\bvoile de parfum\b/i;
const SMALL = /\bmini(?:s|atura)?\b/i;
const DAMAGED = /\b(?:da[ñn]ada|chafada)\b/i;
const REFILL = /\brecargas?\b/i;
const NOT_PERFUME =
  /\b(?:after ?shave|loci[oó]n|bod[iy]|gel|deo|desodorante|crema|balm)\b/i;
// The house in the shop's words, often its initials, then in everybody's.
const HOUSES: [RegExp, string][] = [
  [/^a\.? ?d\b|^adolfo dom[ií]nguez\b|^(?=agua fresca\b)/i, "Adolfo Dominguez"],
  [/^a schlser\b|^angel schlesser\b/i, "Angel Schlesser"],
  [/^a p(?:uig)?\b|^a puig\b/i, "Antonio Puig"],
  [/^alyssa ashley\b/i, "Alyssa Ashley"],
  [/^aramis\b/i, "Aramis"],
  [/^armand bass?i\b/i, "Armand Basi"],
  [/^e a (?=because)|^(?:emporio |giorgio )?armani\b/i, "Armani"],
  [/^benn?etton\b/i, "Benetton"],
  [/^beverli h(?: g)?\b/i, "Giorgio Beverly Hills"],
  [/^biotherm\b/i, "Biotherm"],
  [/^boucheron\b/i, "Boucheron"],
  [/^britney spears\b/i, "Britney Spears"],
  [/^burberry\b/i, "Burberry"],
  [/^bulgari\b|^bvlgari\b/i, "Bvlgari"],
  [/^cabotine de gres\b/i, "Gres Cabotine"],
  [/^cacharel\b|^(?=amor amor\b)/i, "Cacharel"],
  [/^c ?k\b|^calvin klein\b/i, "Calvin Klein"],
  [/^c ?h\b|^carolina herrera\b/i, "Carolina Herrera"],
  [/^cartier\b/i, "Cartier"],
  [/^cerruti\b/i, "Cerruti"],
  [/^chlo[eé](?![a-zé])/i, "Chloe"],
  [/^(?:christian )?dior\b|^(?=dioressence\b)/i, "Dior"],
  [/^clini(?:c|que)\b/i, "Clinique"],
  [/^(?=eau courreges\b)/i, "Courreges"],
  [/^davidof ?f?\b/i, "Davidoff"],
  [/^diesel\b/i, "Diesel"],
  [/^d(?:kn|nk)y\b/i, "DKNY"],
  [/^d ?&? ?g\b|^dolce ?&? ?gabb?ana\b/i, "Dolce Gabbana"],
  [/^dsquared2\b/i, "Dsquared2"],
  [/^dunhill\b/i, "Dunhill"],
  [/^e a (?=green)|^eli[sz]abeth arden\b/i, "Elizabeth Arden"],
  [/^elie saab\b/i, "Elie Saab"],
  [/^escada\b/i, "Escada"],
  [/^est?h?ee lauder\b|^(?=pleasures\b)/i, "Estee Lauder"],
  [/^ghost\b/i, "Ghost"],
  [/^giv[ei]nchy\b/i, "Givenchy"],
  [/^gucci\b/i, "Gucci"],
  [/^guerlain\b|^(?=aqua allegoria\b)/i, "Guerlain"],
  [/^guy laroche\b/i, "Guy Laroche"],
  [/^herm[eè]s\b/i, "Hermes"],
  [/^h ?b\b|^h(?:ugo)? boss\b/i, "Hugo Boss"],
  [/^issey miyake\b/i, "Issey Miyake"],
  [/^j ?p ?g(?: gaultier)?\b|^jean paul gaultier\b/i, "Jean Paul Gaultier"],
  [/^j(?:esus)? del p(?:ozo)? (?=hallow)/i, "Halloween"],
  [/^j(?:esus)? del p(?:ozo)?\b/i, "Jesus del Pozo"],
  [/^jimmy choo\b/i, "Jimmy Choo"],
  [/^juicy couture\b/i, "Juicy Couture"],
  [/^kenzo\b/i, "Kenzo"],
  [/^lacoste\b/i, "Lacoste"],
  [/^lanc[oô]me\b/i, "Lancome"],
  [/^laura biagiott?i\b/i, "Laura Biagiotti"],
  [/^loewe\b/i, "Loewe"],
  [/^lolita(?: lempicka)?\b/i, "Lolita Lempicka"],
  [/^mandarina duck\b/i, "Mandarina Duck"],
  [/^marc jacobs\b/i, "Marc Jacobs"],
  [/^mariah carey\b/i, "Mariah Carey"],
  [/^miu miu\b/i, "Miu Miu"],
  [/^mont? ?blanc\b/i, "Montblanc"],
  [/^moschino\b/i, "Moschino"],
  [/^(?:thierry )?mugler\b/i, "Mugler"],
  [/^n r\b|^narciso rodriguez\b/i, "Narciso Rodriguez"],
  [/^nikos\b/i, "Nikos"],
  [/^nina ricci\b/i, "Nina Ricci"],
  [/^p ?r\b|^paco rabanne\b/i, "Rabanne"],
  [/^prada\b|^(?=la femme prada\b)/i, "Prada"],
  [/^ral(?:ph|hp) lauren?t?\b/i, "Ralph Lauren"],
  [/^roberto cavalli\b/i, "Roberto Cavalli"],
  [/^rochas\b/i, "Rochas"],
  [/^roger gallet\b/i, "Roger & Gallet"],
  [/^scalpers\b/i, "Scalpers"],
  [/^shakira\b/i, "Shakira"],
  [/^shiseido\b/i, "Shiseido"],
  [/^sisley\b/i, "Sisley"],
  [/^tabac\b/i, "Tabac"],
  [/^tiffany & co\b/i, "Tiffany & Co"],
  [/^titto bluni\b/i, "Titto Bluni"],
  [/^tous\b/i, "Tous"],
  [/^trussardi\b/i, "Trussardi"],
  [/^valentino\b/i, "Valentino"],
  [/^versace\b/i, "Versace"],
  [/^v ?& ?l\b/i, "Victorio & Lucchino"],
  [/^v ?& ?r\b/i, "Viktor & Rolf"],
  [/^ysl\b/i, "Yves Saint Laurent"],
  [/^zadig & voltaire\b/i, "Zadig & Voltaire"],
];

const WRITTEN: Record<string, string> = {
  "Adolfo Dominguez": "Adolfo Domínguez",
  "Chloe": "Chloé",
  "Dolce Gabbana": "Dolce & Gabbana",
  "Estee Lauder": "Estée Lauder",
  "Hermes": "Hermès",
  "Lancome": "Lancôme",
};

// Misspelt, shortened or said in another way than by the other shops. Each is
// tried on "house name".
const WORDS: [RegExp, string][] = [
  // parseName() reads "l'eau de parfum" as a parfum; so was the nectar saved.
  [/\bl'eau de parfum\b(?! nectar)/i, "edp"],
  [/\bl'eau de toilette\b/i, "edt"],
  // Another perfume of the house than "Juicy Couture"; parseName() counts a
  // word once.
  [/^Juicy Couture couture\b/i, "Juicy Couture Couturecouture"],
  // In its women's section. The men's have the same name elsewhere.
  [/^(Jimmy Choo) (?=edt\b)/i, "$1 para mulher "],
  [/^(Dolce Gabbana (?:the one|devotion)) (?=edp\b)/i, "$1 para mulher "],
  [/^(Dolce Gabbana light blue) (?=edt\b)/i, "$1 para mulher "],
  [/^Dolce Gabbana light blue men\b/i, "Dolce Gabbana Light Blue pour Homme"],
  [/^Adolfo Dominguez bambu men\b/i, "Adolfo Dominguez Agua de Bambu Man"],
  [/^Angel Schlesser (magique )?woman\b/i, "Angel Schlesser Femme $1"],
  [/\bgenletman\b/i, "gentleman"],
  [/\b(?:agua|aqua) d[ei] (?=gio)/i, "Acqua di "],
  [/\bbecause its\b|\bbecause it's\b/i, "Because it s"],
  [/^(Armani Because .*?)(?: femme| her)/i, "$1"],
  [/\bdiamons\b/i, "Diamonds"],
  [/^Armani lui el\b/i, "Armani Lui"],
  [/\bpour home\b/i, "pour Homme"],
  [/^Boucheron woman\b/i, "Boucheron Femme"],
  [/\bjaipur pour homme\b/i, "Jaipur Homme"],
  [/\bcourious\b/i, "Curious"],
  [/^Burberry (?:for )?men clasica\b/i, "Burberry for Men"],
  [/^Burberry weekend men\b/i, "Burberry Weekend for Men"],
  [/^Burberry weekend woman\b/i, "Burberry Weekend pour Femme"],
  [/\bamathyste\b/i, "Amethyste"],
  [/\bcristaline\b/i, "Crystalline"],
  [/^Calvin Klein (?=(?:be|one|everyone|free|in2u)\b)/i, "Calvin Klein CK "],
  [
    /^(Calvin Klein (?:escape|eternity|obsession)\b.*?) (men|wom[ae]n)\b/i,
    "$1 for $2",
  ],
  [/\bfor woman\b/i, "for Women"],
  [/\bfor for\b/i, "for"],
  [/\bobsesion secret\b/i, "Secret Obsession"],
  [/^Carolina Herrera clasica\b/i, "Carolina Herrera"],
  [/\b212 men heroes forever young\b/i, "212 Heroes"],
  [/\b212 heroes forever young woman\b/i, "212 Heroes for Her"],
  [/\bjadore parfum d'eau\b/i, "Jadore Parfum d'Eau edp"],
  [/\badicct\b/i, "Addict"],
  [/\bmis dior\b/i, "Miss Dior"],
  [/\brose n' ?roses\b/i, "Rose N Roses"],
  [/\bescale portofino\b/i, "Escale a Portofino"],
  [/\belixir aromatic\b/i, "Aromatics Elixir"],
  [/\bchanpiom\b/i, "Champion"],
  [/\bdelicius\b/i, "Delicious"],
  [/\bsummer vives\b/i, "Summer Vibes"],
  [/\bligt?ht? blue\b/i, "Light Blue"],
  [/^Escada specially\b/i, "Escada Especially"],
  [/\bpleasure\b/i, "Pleasures"],
  [/\bangel ou demon\b/i, "Ange ou Demon"],
  [/\bgentelman only\b/i, "Gentlemen Only"],
  [/\bgorgeus\b/i, "Gorgeous"],
  [/\baqua (?:de )?alegoria\b/i, "Aqua Allegoria"],
  [/\brosa rosa\b/i, "Rosa Rossa"],
  [/\bdrakar\b/i, "Drakkar"],
  [/^Hermes (?:h-?)?24 pour homme\b|^Hermes h-24\b/i, "Hermes H24"],
  [/^Hermes terre (?!d'herm)/i, "Hermes Terre d'Hermes "],
  [/^Hugo Boss (?:h b )?men\b/i, "Hugo Boss Hugo Man"],
  [/^Hugo Boss iced men\b/i, "Hugo Boss Hugo Iced for Men"],
  [/^Hugo Boss orange men\b/i, "Hugo Boss Orange Man"],
  [/^Hugo Boss inmotion\b/i, "Hugo Boss In Motion"],
  [/^Hugo Boss jour femme edp v\b/i, "Hugo Boss Jour pour Femme edp"],
  [/\bbottled elixir edp intense\b/i, "Bottled Elixir parfum"],
  [
    /\bthe scent woman elixir parfum intense\b/i,
    "The Scent Elixir for Her parfum",
  ],
  [/\bthe scent le parfum her\b/i, "The Scent for Her le parfum"],
  [/\bthe scent magnetic woman\b/i, "The Scent Magnetic for Her"],
  [/^Issey Miyake woman\b/i, "Issey Miyake L'Eau d'Issey"],
  [/\ba drops\b/i, "A Drop"],
  [/\bpivoine peony\b/i, "Pivoine"],
  [/\bnuit d'issey pour homme\b/i, "Nuit d'Issey"],
  [/^Jean Paul Gaultier clasica\b/i, "Jean Paul Gaultier Classique"],
  [
    /\bscandal pour homme le parfum intense\b/i,
    "Scandal pour Homme edp Intense",
  ],
  [/\bhallowen\b/i, "Halloween"],
  [/\bviva juicy\b/i, "Viva la Juicy"],
  [/^Kenzo flower\b/i, "Kenzo Flower by Kenzo"],
  [/\bpoppy bouquet edp florale\b/i, "Poppy Bouquet edp"],
  [/^Kenzo ikebana\b/i, "Kenzo Flower by Kenzo Ikebana"],
  [/\bdue donne\b/i, "Due Donna"],
  [/\bvulcan edp pour homme\b/i, "Vulcan edp"],
  [/\bmon premier\b/i, "Mon Premier Parfum"],
  [/\bchep&chep\b/i, "Cheap and Chic"],
  [/\btoujour\b/i, "Toujours"],
  [/\bmusc noir rose her\b/i, "for Her Musc Noir Rose"],
  [/^Narciso Rodriguez musc noir\b/i, "Narciso Rodriguez for Her Musc Noir"],
  [/^Narciso Rodriguez woman\b/i, "Narciso Rodriguez for Her"],
  [/\bbleu noir men\b(?! edt extreme)/i, "Bleu Noir for Him"],
  [/\bsculture\b/i, "Sculpture"],
  [/\bair de tems\b/i, "L'Air du Temps"],
  [/^Prada la femme prada\b/i, "Prada La Femme"],
  [/\binfusion amande\b/i, "Infusion d'Amande"],
  [/\binfusion de figue\b/i, "Infusions Figue"],
  [/^Prada fleur d'oranger\b/i, "Prada Infusion de Fleur d'Oranger"],
  [/^Rabanne clasica edt men\b/i, "Rabanne pour Homme edt"],
  [/\blady milion\b/i, "Lady Million"],
  [/\bmillion gold woman\b/i, "Million Gold for Her"],
  [/\bultra violet man\b/i, "Ultraviolet Man"],
  [/\bultra violet woman\b/i, "Ultraviolet"],
  [/\bone million parfum men edp\b/i, "One Million parfum"],
  [/\bone million royal parfum\b/i, "One Million Royal edp"],
  // They are "Elixir Parfum Intense".
  [/^(Rabanne .*\belixir\b.*?) edp intense\b/i, "$1 parfum Intense"],
  [/\bxs black woman\b/i, "Black XS for Her"],
  [/\bralph's club\b/i, "Ralph S Club"],
  [/^Rochas eau (?:de )?rochas (?=\w)(?!ed[ptc]\b)/i, "Rochas "],
  [/\bmon paris for women\b/i, "Mon Paris"],
  [/\bitzia\b/i, "Izia"],
  [/\bturquise\b/i, "Turquoise"],
  [/^Zadig & Voltaire edt men\b/i, "Zadig & Voltaire This is Him edt"],
  [/^Zadig & Voltaire edp woman\b/i, "Zadig & Voltaire This is Her edp"],
  [/\breallly\b/i, "really"],
  [/\bthis is really men\b/i, "This is Really Him"],
  [/\bthis is really woman\b/i, "This is Really Her"],
  [
    /^Zadig & Voltaire undressed men\b/i,
    "Zadig & Voltaire This is Him Undressed",
  ],
  [
    /^Zadig & Voltaire undressed woman\b/i,
    "Zadig & Voltaire This is Her Undressed",
  ],
  [
    /^Zadig & Voltaire vibes freedom men\b/i,
    "Zadig & Voltaire This is Him Vibes of Freedom",
  ],
  [
    /^Zadig & Voltaire vibes freedom woman\b/i,
    "Zadig & Voltaire This is Her Vibes of Freedom",
  ],
];

/** Said of whom it is for; it stays where it is the name's own. */
const FOR_HIM = /\b(?:men|man|hombre|hombres)\b/i;
const FOR_HER = /\b(?:wom[ae]n|mujer)\b/i;
const OWN_WORD =
  /\bfor (?:wo)?men\b|\b212 (?:(?:sexy|vip) )?men\b|\b212 woman\b|^Bvlgari man\b|\b(?:001|hugo|orange|bambu|ultraviolet) (?:wo)?man\b|\beuphoria men\b/i;

export interface ReadTitle {
  brand: string;
  /** In the words parseName() knows. */
  name: string;
  sizeMl: number;
  offerType: OfferType;
  /** What a set holds, or that a bottle has no cap. */
  contents: string | null;
}

/** Null when it is not a new, full bottle or a set with one, or when the
 * shop leaves out the size, the concentration or a house we know. */
export function readTitle(written: string): ReadTitle | null {
  const title = written.replace(/[´`’]/g, "'").replace(/\s+/g, " ").trim();
  const set = /^set\b|\+/i.test(title);
  const [bottle, ...more] = title.replace(/^set /i, "").split("+");
  const tester = TESTER.test(title);
  if (
    NOT_LIKE_THE_OTHERS.test(title) || UNKNOWN_CONCENTRATION.test(title) ||
    (!set && NOT_PERFUME.test(title)) ||
    SMALL.test(bottle) || (DAMAGED.test(title) && !tester)
  ) return null;
  const size = [...bottle.matchAll(SIZE)].at(-1);
  if (!size || Number(size[1]) < SMALLEST_ML) return null;
  // After the size, only remarks: "* NUEVO FORMATO", "UNISEX/CAJA SIN CELOFAN".
  let name = bottle.slice(0, size.index).replace(/\./g, " ")
    .replace(/\btolilette\b/i, "toilette").trim();
  const house = HOUSES.find(([begins]) => begins.test(name));
  if (!house || !CONCENTRATION.test(name)) return null;
  name = `${house[1]} ${name.replace(house[0], "").trim()}`;
  const [him, her] = [FOR_HIM, FOR_HER].map((who) => who.test(name));
  for (const [pattern, right] of WORDS) name = name.replace(pattern, right);
  const without = name.replace(FOR_HIM, " ").replace(FOR_HER, " ");
  // "DKNY Women" would be left without a name.
  if (
    !OWN_WORD.test(name) &&
    without.slice(house[1].length).replace(CONCENTRATION, "").trim()
  ) name = without;
  const offerType = set
    ? "gift_set"
    : REFILL.test(title)
    ? "refill"
    : tester
    ? "tester"
    : "bottle";
  return {
    brand: WRITTEN[house[1]] ?? house[1],
    name: [
      name,
      him && !her ? "para homem" : her && !him ? "para mulher" : "",
      {
        gift_set: "coffret",
        refill: "refill",
        tester: "tester",
        bottle: "",
      }[offerType],
    ].join(" ").replace(/\s+/g, " ").trim(),
    sizeMl: Number(size[1]),
    offerType,
    contents: set
      ? [size[0], ...more].map((item) => item.trim()).join(" + ")
      : NO_CAP.test(title)
      ? "no cap"
      : null,
  };
}

/** Of the text between two marks, or null when the page has another shape. */
const between = (html: string, pattern: RegExp): string | null => {
  const found = html.match(pattern)?.[1];
  return found === undefined
    ? null
    : decodeEntities(found).replace(/\s+/g, " ").trim();
};

/** The product page: one bottle, with how many are left. */
function parsePage(html: string, url: string): ParsedPage {
  if (between(html, /<meta property="og:url" content="([^"]*)">/) !== url) {
    throw new PageNotUnderstood("another page");
  }
  const title = between(html, /<h1[^>]*>([^<]*)<\/h1>/);
  const sku = between(html, /<h6[^>]*>Ref\.: (\d+)<\/h6>/);
  // "<old> > 71.28 € -46%", or only "20.00 €".
  const [, price] = between(
    html,
    /<h2[^>]*\bno-preu-article-detall"[^>]*>([\s\S]*?)<\/h2>/,
  )?.replace(/<span class="tachado">.*?<\/span>/, "").replace(/<[^>]+>/g, "")
    .match(/^\s*(\d+\.\d\d)\s*€/) ?? [];
  const units = between(html, /<select name="UNID"[^>]*>([\s\S]*?)<\/select>/);
  if (!title || !sku || units === null) {
    throw new PageNotUnderstood("no product");
  }
  const read = readTitle(title);
  if (!read) throw new PageNotUnderstood(`not a new perfume: ${title}`);
  const { brand, sizeMl, offerType, contents } = read;
  return {
    brand,
    offers: [{
      sku,
      gtin: null,
      sizeMl,
      offerType,
      priceCents: centsOf(price, "EUR"),
      inStock: units.includes("<option"),
      contents,
    }],
    moreUrls: [],
  };
}

// The shop's own lists, 12 products a page; everything past the last page is
// the first one again. `start` counts the pages of the three, one list's from
// its thousand on.
const LISTS = ["hombre", "mujer", "sets-regalo"];
const PER_PAGE = 12;
const LIST = 1000;
const PRODUCT =
  /<a href="\.\/((?:hombre|mujer|sets-regalo)\/[a-z0-9-]+\.html)"><h6>([^<]*)<\/h6><\/a>/g;

async function readList(get: Get, start: number) {
  const [list, page] = [Math.floor(start / LIST), start % LIST + 1];
  const html = await get(
    `${origin}/${LISTS[list]}.html${page > 1 ? `?pagina=${page}` : ""}`,
  );
  const total = between(
    html,
    /<span class="badge">(\d+)<\/span>\s*resultados/,
  );
  const listed = [...html.matchAll(PRODUCT)];
  if (!total || listed.length === 0) throw new PageNotUnderstood("no products");
  const products = listed.flatMap(([, path, title]) => {
    const read = readTitle(decodeEntities(title));
    return read ? [{ url: `${origin}/${path}`, name: read.name }] : [];
  });
  const next = page * PER_PAGE < Number(total)
    ? start + 1
    : list + 1 < LISTS.length
    ? (list + 1) * LIST
    : null;
  return { products, next };
}

export const almacen: ShopAdapter = {
  id: "almacen",
  origin,
  readList,
  parsePage,
};
