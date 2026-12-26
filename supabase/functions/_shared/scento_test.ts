import { assertEquals } from "@std/assert";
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
    const page = slug && { url: `https://www.scento.com/perfumes/${slug}` };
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
  // Known by name only: the link leads to the house.
  const listed = scento([match("Sauvage", "Dior", "brand/dior")]);
  assertEquals(
    await lookUpInfo("Dior", "Sauvage", "eau de toilette", listed.get),
    null,
  );
  assertEquals(listed.asked.length, 1);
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
