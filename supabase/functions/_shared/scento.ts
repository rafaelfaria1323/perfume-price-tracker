// A perfume's notes, from Scento's free API (docs/sources.md): one look-up per
// perfume, when it is opened, then cached. Never a copy of their catalogue.
import { PageGone } from "./fetcher.ts";
import { sameHouse, slugOf, squash } from "./naming.ts";
import { isObject, type Json, listOf, textOf } from "./structured_data.ts";
import type { Concentration } from "./types.ts";

export interface PerfumeInfo {
  family: string | null;
  top: string[];
  heart: string[];
  base: string[];
  /** The notes in one list, when Scento has no pyramid. */
  notes: string[];
  /** Scento's page, shown as the source. */
  page: string;
}

const API = "https://www.scento.com/api/perfume/v1";

const words = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf).filter(Boolean) : [];

function read(body: string): { detail: Json; page: string } {
  const folio = JSON.parse(body);
  if (!isObject(folio) || !isObject(folio.detail)) {
    throw new Error("Scento answered something else");
  }
  return {
    detail: folio.detail,
    page: isObject(folio.scento_page) ? textOf(folio.scento_page.url) : "",
  };
}

/** Null when Scento does not know this perfume in this concentration. */
export async function lookUpInfo(
  brand: string,
  name: string,
  concentration: Concentration,
  get: (url: string) => Promise<string>,
): Promise<PerfumeInfo | null> {
  const search = read(
    // With its house: "Femme" alone finds ten others.
    await get(
      `${API}/search?q=${encodeURIComponent(`${brand} ${name}`)}&kind=perfume`,
    ),
  );
  const ofHouse = listOf(search.detail.matches).filter((m) =>
    sameHouse(textOf(m.house), brand)
  );
  // "Sauvage Eau de Parfum" is its own entry; "Sauvage" is the original.
  // Ours is "Bottled" where they say "Boss Bottled".
  const longer = `${brand.split(" ").pop()} ${name}`;
  const match = [name, longer]
    .flatMap((said) => [`${said} ${concentration}`, said])
    .map((wanted) =>
      ofHouse.find((m) => squash(textOf(m.name)) === squash(wanted))
    )
    .find((found) => found !== undefined);
  if (!match) return null;

  // Many link only to their house, though their notes are where the others' are.
  const [said, house] = [textOf(match.name), textOf(match.house)];
  const linked = textOf(match.page).split("/perfumes/")[1];
  const slug = linked || `${slugOf(said)}-${slugOf(house)}`;
  let answer: { detail: Json; page: string };
  try {
    answer = read(await get(`${API}/perfumes/${slug}`));
  } catch (error) {
    if (!linked && error instanceof PageGone) return null;
    throw error;
  }
  const { detail, page } = answer;
  // An address we made may be another perfume's.
  const same = squash(textOf(detail.name)) === squash(said) &&
    sameHouse(textOf(detail.house), house);
  if (!linked && !same) return null;
  const stated = textOf(detail.concentration).toLowerCase();
  if (stated && stated !== concentration) return null;
  // Not said there: then the name has to say it.
  const named = squash(said).endsWith(squash(concentration));
  if (!linked && !stated && !named) return null;
  const pyramid = isObject(detail.pyramid) ? detail.pyramid : {};
  return {
    family: textOf(detail.family) || null,
    top: words(pyramid.top),
    heart: words(pyramid.heart),
    base: words(pyramid.base),
    notes: words(detail.notes),
    page: page || textOf(match.page),
  };
}
