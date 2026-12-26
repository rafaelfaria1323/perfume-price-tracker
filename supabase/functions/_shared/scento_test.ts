import { assertEquals, assertRejects } from "@std/assert";
import { PageGone } from "./fetcher.ts";
import { lookUpInfo } from "./scento.ts";

const api = "https://www.scento.com/api/perfume/v1";
const match = (name: string, house: string, page: string) => ({
  kind: "perfume",
  name,
  house,
  page: `https://www.scento.com/${page}`,
});
// As answered on 2026-12-25, trimmed.
const sauvages = [
  match("Sauvage", "Dior", "perfumes/sauvage-dior"),
  match("Sauvage Elixir", "Dior", "perfumes/sauvage-elixir-dior"),
  match("Sauvage Eau de Parfum", "Dior", "perfumes/sauvage-eau-de-parfum-dior"),
];
const portraits: Record<string, unknown> = {
  "sauvage-dior": {
    concentration: "eau de toilette",
    family: "Sunlit Citrus",
    pyramid: null,
    notes: ["Bergamot", "Pepper", "Amberwood"],
  },
  "sauvage-eau-de-parfum-dior": {
    concentration: "eau de parfum",
    family: "Spice Route",
    pyramid: { top: ["Bergamot"], heart: ["Lavender"], base: ["Vanilla"] },
    notes: null,
  },
};

function scento(matches: unknown[]) {
  const asked: string[] = [];
  const get = (url: string) => {
    asked.push(url);
    const slug = url.split("/perfumes/")[1];
    const detail = slug ? portraits[slug] : { matches };
    const page = slug && {
      url: slug.endsWith("-burberry")
        ? "https://www.scento.com/brand/burberry"
        : `https://www.scento.com/perfumes/${slug}`,
    };
    return Promise.resolve(JSON.stringify({ detail, scento_page: page }));
  };
  return { asked, get };
}

Deno.test("Scento: the flat list of notes when there is no pyramid", async () => {
  const t = scento(sauvages);
  assertEquals(await lookUpInfo("Dior", "Sauvage", "eau de toilette", t.get), {
    family: "Sunlit Citrus",
    top: [],
    heart: [],
    base: [],
    notes: ["Bergamot", "Pepper", "Amberwood"],
    page: "https://www.scento.com/perfumes/sauvage-dior",
  });
  assertEquals(t.asked, [
    `${api}/search?q=Dior%20Sauvage&kind=perfume`,
    `${api}/perfumes/sauvage-dior`,
  ]);
});

Deno.test("Scento: the concentration we asked for, with its pyramid", async () => {
  const info = await lookUpInfo(
    "DIOR",
    "Sauvage",
    "eau de parfum",
    scento(sauvages).get,
  );
  assertEquals([info?.top, info?.heart, info?.base, info?.notes], [
    ["Bergamot"],
    ["Lavender"],
    ["Vanilla"],
    [],
  ]);
});

Deno.test("Scento: never the notes of something else", async () => {
  // Only the eau de toilette and the elixir are known.
  const two = scento(sauvages.slice(0, 2));
  assertEquals(
    await lookUpInfo("Dior", "Sauvage", "eau de parfum", two.get),
    null,
  );
  assertEquals(
    await lookUpInfo("Dior", "Sauvage", "parfum", scento(sauvages).get),
    null,
  );
  assertEquals(
    await lookUpInfo(
      "Chanel",
      "Sauvage",
      "eau de toilette",
      scento(sauvages).get,
    ),
    null,
  );
  assertEquals(
    await lookUpInfo("Dior", "Sauvage", "eau de toilette", scento([]).get),
    null,
  );
});

Deno.test("Scento: names compared without accents, apostrophes or the long brand", async () => {
  portraits["si"] = {
    concentration: "eau de parfum",
    family: null,
    pyramid: null,
    notes: ["Rose"],
  };
  const t = scento([match("Sì", "Armani", "perfumes/si")]);
  const info = await lookUpInfo("Giorgio Armani", "Si", "eau de parfum", t.get);
  assertEquals([info?.notes, info?.family], [["Rose"], null]);
});

Deno.test("Scento: a name that says its house's last word", async () => {
  const boss = [
    match("Boss Bottled", "Hugo Boss", "perfumes/sauvage-eau-de-parfum-dior"),
    match("Boss Bottled Night", "Hugo Boss", "perfumes/sauvage-dior"),
  ];
  const info = await lookUpInfo(
    "Hugo Boss",
    "Bottled Night",
    "eau de toilette",
    scento(boss).get,
  );
  assertEquals(info?.family, "Sunlit Citrus");
});

Deno.test("Scento: a perfume whose link leads only to its house", async () => {
  // As answered on 2026-12-26, trimmed.
  const hero = match("Hero Eau de Toilette", "Burberry", "brand/burberry");
  portraits["hero-eau-de-toilette-burberry"] = {
    name: "Hero Eau de Toilette",
    house: "Burberry",
    concentration: "eau de toilette",
    family: "Wood & Root",
    pyramid: { top: ["Bergamot"], heart: ["Cedarwood"], base: ["Pepper"] },
    notes: null,
  };
  const t = scento([hero]);
  const ask = (get: typeof t.get) =>
    lookUpInfo("Burberry", "Hero", "eau de toilette", get);
  const info = await ask(t.get);
  assertEquals([info?.family, info?.top], ["Wood & Root", ["Bergamot"]]);
  assertEquals(t.asked[1], `${api}/perfumes/hero-eau-de-toilette-burberry`);
  // The page Scento links to, not the address we made.
  assertEquals(info?.page, "https://www.scento.com/brand/burberry");

  // Another perfume at the address we made.
  portraits["hero-eau-de-toilette-burberry"] = {
    ...portraits["hero-eau-de-toilette-burberry"] as object,
    name: "Hero",
  };
  assertEquals(await ask(scento([hero]).get), null);

  // Nothing there: not known, rather than asked again at every opening.
  const gone = scento([hero]);
  assertEquals(
    await ask((url) =>
      url.includes("/perfumes/")
        ? Promise.reject(new PageGone(url))
        : gone.get(url)
    ),
    null,
  );
});

Deno.test("Scento: an address we made needs the same house and concentration", async () => {
  // Linked to the list of perfumes, not even to its house.
  const plain = match("Pour Homme", "Kenzo", "perfumes");
  const ask = (detail: unknown) => {
    portraits["pour-homme-kenzo"] = detail;
    return lookUpInfo(
      "Kenzo",
      "Pour Homme",
      "eau de toilette",
      scento([plain]).get,
    );
  };
  const detail = {
    name: "Pour Homme",
    house: "Kenzo",
    concentration: "eau de toilette",
    family: "Wood & Root",
  };
  assertEquals((await ask(detail))?.family, "Wood & Root");
  assertEquals(await ask({ ...detail, house: "Zara" }), null);
  assertEquals(await ask({ ...detail, concentration: "parfum" }), null);
  assertEquals(await ask({ ...detail, concentration: null }), null);
});

Deno.test("Scento: a linked page that is gone is an error, not an answer", async () => {
  const t = scento(sauvages);
  await assertRejects(
    () =>
      lookUpInfo(
        "Dior",
        "Sauvage",
        "eau de toilette",
        (url) =>
          url.includes("/perfumes/")
            ? Promise.reject(new PageGone(url))
            : t.get(url),
      ),
    PageGone,
  );
});
