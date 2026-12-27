import { assert, assertEquals, assertNotEquals } from "@std/assert";
import {
  brandAndName,
  offerTypeOf,
  parseAddress,
  parseName,
} from "./naming.ts";

const primor = (slug: string) =>
  parseAddress("primor", `https://pt.primor.eu/pt_pt/${slug}.html`);
const pc = (path: string) =>
  parseAddress("pc", `https://www.perfumesecompanhia.pt/pt/${path}.html`);

/** Both are perfumes, and the same one. */
function same(a: ReturnType<typeof primor>, b: ReturnType<typeof primor>) {
  assert(a && b);
  assertEquals([a.matchKey, a.concentration], [b.matchKey, b.concentration]);
}

Deno.test("a gift set and a bottle of one perfume share its key", () => {
  const set = primor(
    "carolina-herrera-coffret-good-girl-blush-eau-de-parfum-152472",
  );
  const bottle = pc("carolina-herrera-good-girl-blush-eau-de-parfum/12345M");
  same(set, bottle);
  assertEquals([set?.offerType, bottle?.offerType], ["gift_set", "bottle"]);
});

Deno.test("shops writing a name differently still match", () => {
  same(
    pc("baldessarini-baldessarini-uomo-coffret-eau-de-toilette/61906M"),
    primor("baldessarini-uomo-eau-de-toilette-1"),
  );
  same(
    primor("givenchy-l-interdit-eau-de-parfum-2"),
    pc("givenchy-linterdit-eau-de-parfum/67088"),
  );
  same(
    primor("issey-miyake-l-eau-d-issey-pour-homme-eau-de-parfum-1"),
    pc("issey-miyake-leau-dissey-pour-homme-eau-de-parfum---recarga/64047M"),
  );
  same(
    primor("dolce-gabbana-the-one-eau-de-parfum-3"),
    pc("dolceandgabbana-the-one-eau-de-parfum/38574M"),
  );
  same(
    primor("armani-si-eau-de-parfum-4"),
    pc("giorgio-armani-armani-si-eau-de-parfum/5M"),
  );
  same(
    primor("dior-dior-j-adore-eau-de-parfum-para-mulher-111892"),
    pc("dior-jadore-eau-de-parfum/9M"),
  );
  same(
    primor("yves-saint-laurent-libre-le-parfum-perfume-feminino-112033"),
    pc("yves-saint-laurent-libre-le-parfum/9M"),
  );
});

Deno.test("flankers and concentrations stay apart", () => {
  const pairs = [
    [
      "carolina-herrera-good-girl-eau-de-parfum-1",
      "carolina-herrera-good-girl-blush-eau-de-parfum-1",
    ],
    ["dior-sauvage-eau-de-parfum-1", "dior-sauvage-eau-de-toilette-1"],
    ["dior-sauvage-eau-de-parfum-1", "dior-sauvage-elixir-1"],
    ["dior-sauvage-parfum-1", "dior-sauvage-extrait-1"],
    ["dior-sauvage-parfum-1", "dior-sauvage-elixir-1"],
    [
      "dior-j-adore-eau-de-parfum-1",
      "dior-j-adore-eau-de-parfum-infinissime-1",
    ],
    [
      "armaf-club-de-nuit-women-eau-de-parfum-1",
      "armaf-club-de-nuit-man-eau-de-parfum-1",
    ],
  ];
  for (const [a, b] of pairs) {
    const [x, y] = [primor(a), primor(b)];
    assert(x && y, `${a} / ${b}`);
    assertNotEquals([x.matchKey, x.concentration], [
      y.matchKey,
      y.concentration,
    ]);
  }
});

Deno.test("concentrations", () => {
  const of = (slug: string) => primor(slug)?.concentration;
  assertEquals(of("x-y-eau-de-parfum-1"), "eau de parfum");
  assertEquals(of("x-y-edp-1"), "eau de parfum");
  assertEquals(of("x-y-eau-de-perfume-1"), "eau de parfum");
  assertEquals(of("x-y-eau-toilette-1"), "eau de toilette");
  assertEquals(of("x-y-agua-de-colonia-1"), "eau de cologne");
  assertEquals(of("tabac-tabac-colonia-para-homem-1"), "eau de cologne");
  assertEquals(of("x-y-extrait-de-parfum-1"), "parfum");
  assertEquals(of("dior-sauvage-elixir-1"), "elixir");
});

Deno.test("offer types", () => {
  assertEquals(
    offerTypeOf("Power of You Eau de Parfum Estojo de presente"),
    "gift_set",
  );
  assertEquals(offerTypeOf("Conjunto Black Eau de Toilette"), "gift_set");
  assertEquals(offerTypeOf("Tester Good Girl"), "tester");
  assertEquals(offerTypeOf("Good Girl sem caixa"), "tester");
  assertEquals(offerTypeOf("Good Girl recarga 150 ml"), "refill");
  assertEquals(offerTypeOf("Good Girl frasco recarregável"), "bottle");
  assertEquals(offerTypeOf("good-girl-recarregavel"), "bottle");
  assertEquals(offerTypeOf("Good Girl"), "bottle");
});

Deno.test("what is not a perfume is left out", () => {
  for (
    const slug of [
      "lola-tesoura-de-barba-e-nariz-1747",
      "x-desodorizante-eau-de-parfum-1",
      "beauty-formulas-elixir-bucal-daily-defence-1",
      "gliss-champo-elixir-de-oleo-1",
      "revlon-elixir-de-orofluido-1",
      "neutrogena-creme-sem-perfume-1",
      "acqua-di-parma-colonia-essenza-deodorant-spray-1",
      "kerastase-chronologiste-lhuile-de-parfum-1",
    ]
  ) assertEquals(primor(slug), null, slug);
  assertEquals(pc("max-factor-colour-elixir---batom/70304M"), null);
});

Deno.test("a gift set with a shower gel is still a perfume set", () => {
  assertEquals(
    primor("x-y-coffret-eau-de-parfum-gel-de-banho-1")?.offerType,
    "gift_set",
  );
});

Deno.test("titles read as brand and name", () => {
  assertEquals(
    primor("carolina-herrera-coffret-good-girl-blush-eau-de-parfum-152472")
      ?.title,
    "Carolina Herrera Good Girl Blush",
  );
  assertEquals(
    pc("chanel-bleu-de-chanel-eau-de-parfum/1M")?.title,
    "Chanel Bleu de Chanel",
  );
  assertEquals(
    primor("dior-dior-homme-eau-de-toilette-para-homem-1")?.title,
    "Dior Homme",
  );
  assertEquals(
    primor("carolina-herrera-212-vip-eau-de-toilette-1")?.title,
    "Carolina Herrera 212 Vip",
  );
});

Deno.test("an address that is not a product page is no perfume", () => {
  assertEquals(parseAddress("primor", "not an address"), null);
  assertEquals(parseAddress("primor", "https://pt.primor.eu/"), null);
});

Deno.test("spellings seen in the shops' lists", () => {
  assertEquals(pc("chanel-chance-parfum-cheveux/19460M"), null);
  assertEquals(pc("dior-miss-dior-parfum-solide/63248M"), null);
  assertEquals(
    pc(
      "jean-paul-gaultier-scandal-him-pour-homme-eau-de-toilette-reffil/31732M",
    )?.offerType,
    "refill",
  );
  same(
    pc("gucci-gucci-guilty-pour-homme-edt-vap-150-ml/32417M"),
    primor("gucci-guilty-pour-homme-eau-de-toilette-1"),
  );
});

Deno.test("brand and name, once a page has told us the brand", () => {
  assertEquals(
    brandAndName("Carolina Herrera Good Girl Blush", "Carolina Herrera"),
    {
      brand: "Carolina Herrera",
      name: "Good Girl Blush",
    },
  );
  assertEquals(brandAndName("Lancome la Vie Est Belle", "LANCÔME"), {
    brand: "Lancôme",
    name: "La Vie Est Belle",
  });
  assertEquals(
    brandAndName("Dolce Gabbana The One", "Dolce & Gabbana").name,
    "The One",
  );
  assertEquals(brandAndName("Armani Si", "Giorgio Armani"), {
    brand: "Giorgio Armani",
    name: "Si",
  });
  assertEquals(brandAndName("Dior Homme", "Dior").name, "Homme");
  // Not the brand of the title, or nothing but the brand: left alone.
  assertEquals(brandAndName("Sauvage", "Dior"), { brand: "", name: "Sauvage" });
  assertEquals(brandAndName("Chanel", "Chanel"), { brand: "", name: "Chanel" });
  assertEquals(brandAndName("Chanel N5", ""), { brand: "", name: "Chanel N5" });
});

Deno.test("for him or for her, where the shop says it", () => {
  const of = (slug: string) => primor(slug)?.gender;
  assertEquals(of("calvin-klein-ck-in2u-para-ela-edt-51062"), "w");
  assertEquals(of("calvin-klein-ck-in2u-para-ele-edt-51064"), "m");
  assertEquals(of("pacha-ibiza-24-7-hombre-edt-51560"), "m");
  assertEquals(of("x-y-eau-de-parfum-feminino-1"), "w");
  assertEquals(of("dior-j-adore-eau-de-parfum-111694"), "");
  assertEquals(of("x-y-eau-de-parfum-para-homem-e-mulher-1"), "");
});

Deno.test("a refill in Primor's words", () => {
  assertEquals(offerTypeOf("Refil EDP 100ml"), "refill");
  assertEquals(offerTypeOf("150 ml Não recarregável"), "bottle");
});

Deno.test("One Million and 1 Million are one", () => {
  const one = primor("rabanne-one-million-eau-de-toilette-para-hombre-112288");
  const other = pc("rabanne-1-million-eau-de-toilette/37772M");
  assertEquals(one?.matchKey, other?.matchKey);
  assertEquals(one?.title, "Rabanne 1 Million");
});

Deno.test("a name said twice may be another perfume", () => {
  const key = (name: string) => parseName(name)?.matchKey;
  assertEquals(key("Marc Jacobs Bang Eau de Toilette"), "bang jacobs marc");
  assertEquals(
    key("Marc Jacobs Bang Bang Eau de Toilette"),
    "bangbang jacobs marc",
  );
  assertEquals(key("Tom Ford Noir Eau de Parfum"), "ford noir tom");
  assertEquals(
    key("Tom Ford Noir de Noir Eau de Parfum"),
    "ford noirdenoir tom",
  );
  assertEquals(
    key("Juicy Couture Couture Couture Eau de Parfum"),
    "couture couturecouture juicy",
  );
  assertEquals(
    key("Juicy Couture Juicy Couture Eau de Parfum"),
    "couture juicy",
  );
  assertEquals(key("Cacharel Amor Amor Eau de Toilette"), "amor cacharel");
  // The house is called by both names.
  assertNotEquals(
    key("Margot & Tita Les Secrets de Margot Eau de Parfum"),
    key("Margot & Tita Les Secrets de Tita Eau de Parfum"),
  );
});

Deno.test("a house named twice is cut off once", () => {
  assertEquals(brandAndName("Burberry My Burberry Blush", "BURBERRY"), {
    brand: "Burberry",
    name: "My Burberry Blush",
  });
  assertEquals(brandAndName("Dior Miss Dior", "Dior").name, "Miss Dior");
  // Its own first word is not yet the house.
  assertEquals(brandAndName("Rocco Barocco For Me", "Rocco Barocco"), {
    brand: "Rocco Barocco",
    name: "For Me",
  });
  assertEquals(brandAndName("Miu Miu Leau Rosee", "MIU MIU"), {
    brand: "Miu Miu",
    name: "Leau Rosee",
  });
  assertEquals(brandAndName("Armani My Way", "Giorgio Armani").name, "My Way");
  // The whole title is the house.
  assertEquals(brandAndName("Miu Miu", "MIU MIU"), {
    brand: "",
    name: "Miu Miu",
  });
});

Deno.test("a word said twice by mistake is said once, a double name stays", () => {
  for (
    const [written, title] of [
      ["Hugo Boss Boss Bottled Night", "Hugo Boss Bottled Night"],
      ["Hugo Boss Hugo Boss Boss Alive", "Hugo Boss Alive"],
      ["Jean Paul Gaultier Gaultier Divine", "Jean Paul Gaultier Divine"],
      ["Cerruti 1881 1881 Silver", "Cerruti 1881 Silver"],
      ["Roberto Cavalli Cavalli", "Roberto Cavalli"],
      ["Gucci Guilty Intense Intense", "Gucci Guilty Intense"],
      ["Tous Tous Tous", "Tous"],
      ["Dior Dior Dior Addict", "Dior Addict"],
      ["Miu Miu Miu Miu", "Miu Miu"],
      ["Miu Miu Leau Rosee", "Miu Miu Leau Rosee"],
      ["Cacharel Amor Amor", "Cacharel Amor Amor"],
      ["Viktor Rolf Bon Bon", "Viktor Rolf Bon Bon"],
      ["Lacoste L 12 12 Blanc", "Lacoste L 12 12 Blanc"],
    ]
  ) {
    assertEquals(parseName(`${written} Eau de Parfum`)?.title, title, written);
  }
});

const keyOf = (name: string) => parseName(name)?.matchKey;

Deno.test("the shop's words for a gift set are not the perfume's name", () => {
  const titles = {
    "hermes-coffret-presente-terre-d-hermes-parfum": "Hermes Terre Dhermes",
    "guerlain-habit-rouge-eau-de-toilette-em-estojo-para-oferta":
      "Guerlain Habit Rouge",
    "hello-kitty-coffret-unicornio-arco-iris-eau-de-parfum-de-oferta":
      "Hello Kitty Unicornio Arco Iris",
    "gucci-gucci-guilty-pour-homme-eau-de-parfum-coffret-de-oferta-de-ferias-para-homem":
      "Gucci Guilty pour Homme",
    "yves-saint-laurent-y-eau-de-parfum-coffret-dia-do-pai":
      "Yves Saint Laurent Y",
    "gucci-coffret-guilty-eau-de-parfum-pour-homme-para-o-dia-do-pai":
      "Gucci Guilty pour Homme",
    "armani-coffret-de-natal-armani-code-le-parfum": "Armani Code",
    "marc-jacobs-perfect-eau-de-parfum-estuche-de-regalo":
      "Marc Jacobs Perfect",
    "police-potion-for-him-eau-de-parfum-caixa-de-oferta":
      "Police Potion For Him",
    "jimmy-choo-rose-passion-eau-de-parfum-set-de-regalo":
      "Jimmy Choo Rose Passion",
  };
  for (const [slug, title] of Object.entries(titles)) {
    const read = parseName(slug);
    assertEquals([read?.title, read?.offerType], [title, "gift_set"]);
  }
  // A bottle's name may speak of Christmas.
  assertEquals(
    parseName("sentio-feliz-natal-eau-de-parfum")?.title,
    "Sentio Feliz Natal",
  );
});

Deno.test("small words, houses and apostrophes written in several ways", () => {
  for (
    const [a, b] of [
      ["Montale Paris So Amber Unissex", "Montale Paris So Amber"],
      ["Roja Parfums Amber Aoud", "Roja Amber Aoud"],
      ["Kilian Paris Angels Share", "Kilian Angels' Share"],
      ["Mont Blanc Explorer", "Montblanc Explorer"],
      ["Ralph Lauren Ralph's Club", "Ralph Lauren Ralph s Club"],
      ["Hermes Un Jardin Sur Lagune", "Hermès Un Jardin sur la Lagune"],
      ["Hermes cofre Terre Intense", "Hermès Terre d'Hermès Intense"],
    ]
  ) assertEquals(keyOf(`${a} edp`), keyOf(`${b} edp`), a);
  for (
    const [a, b] of [
      ["Juicy Couture Couture La La", "Juicy Couture"],
      ["Antonio Banderas The Icon", "Antonio Banderas Icon"],
      ["Lolita Lempicka Le Parfum", "Lolita Lempicka Parfum"],
      ["Yves Saint Laurent Y", "Yves Saint Laurent"],
    ]
  ) assertNotEquals(keyOf(`${a} edp`), keyOf(`${b} edp`), a);
});

Deno.test("for men, pour homme and man are one, in a name long enough", () => {
  const key = "cool davidoff water|m";
  for (const him of ["For Men", "Men", "Man", "pour Homme", "Homme"]) {
    const read = parseName(`Davidoff Cool Water ${him} edt`);
    assertEquals([read?.matchKey, read?.gender], [key, "m"], him);
  }
  assertEquals(
    keyOf("Gucci Guilty pour Femme edp"),
    keyOf("Gucci Guilty Woman edp"),
  );
  assertEquals(
    keyOf("Calvin Klein Eternity For Men Amber edp"),
    keyOf("Calvin Klein Eternity Amber For Men edp"),
  );
  // What the shop files it under counts more than a word of the name.
  assertEquals(
    parseName("Davidoff Cool Water Man edt mulher")?.gender,
    "w",
  );
  // Only the gender tells these from another: kept apart in save_catalogue().
  assertEquals(keyOf("Davidoff Cool Water edt homem"), "cool davidoff water");
});

Deno.test("a short name keeps its words for him and for her", () => {
  for (
    const [a, b] of [
      ["Versace Man", "Versace pour Homme"],
      ["Bvlgari Man", "Bvlgari pour Homme"],
      ["Hugo Boss Hugo Woman", "Hugo Boss Femme"],
      ["Yves Saint Laurent Men", "Yves Saint Laurent pour Homme"],
      ["Karl Lagerfeld For Her", "Karl Lagerfeld pour Femme"],
      ["Narciso Rodriguez For Her", "Narciso Rodriguez Narciso"],
      ["Burberry Her", "Burberry Women"],
      ["Rochas Femme", "Rochas"],
    ]
  ) assertNotEquals(keyOf(`${a} edp`), keyOf(`${b} edp`), a);
  assertEquals(keyOf("Coach For Men edt"), keyOf("Coach Man edt"));
  assertEquals(keyOf("Kenzo Homme edt"), keyOf("Kenzo pour Homme edt"));
});
