// The scent family a shop writes ("Blumig-holzig", "Floreale fruttata"), as
// one of Scento's or one of three more, all known to the app
// (scent_family.dart).
import { decodeEntities } from "./html.ts";
import { slugOf } from "./naming.ts";

const word = (pattern: string) => new RegExp(`(?<![a-z])(?:${pattern})`);

const CLEAR: [RegExp, string][] = [
  [word("blumig|flora[li]|floreal"), "Petal Garden"],
  [word("zitr|citr|agrum|hesperid"), "Sunlit Citrus"],
  [word("frucht|frut|fruit"), "Orchard Fruit"],
  [word("grun|verde|vert"), "Green Leaf"],
  [word("aquat|acquat|marin"), "Salt & Mineral"],
  [word("moschus|muschiat|almisc|musqu"), "Skin Musk"],
  [word("pudr|cipriat|atalc|poudr"), "Powder Veil"],
  [word("wurzig|speziat|especiad|temperad|epic"), "Spice Route"],
  [word("holzig|legnos|amadeirad|bois"), "Wood & Root"],
  [word("leder|cuoi|couro|cuir"), "Smoke & Leather"],
  [word("orient|ambra|ambar|amber|ambre"), "Amber & Resin"],
  [word("gourm|vanil|baunilh|doce(?![a-z])"), "Velvet Sweet"],
  [word("oud(?![a-z])"), "Oud Court"],
];
// None of Scento's, and said beside a clearer word more often than alone.
const VAGUE: [RegExp, string][] = [
  [word("aromat|foug"), "Aromatic"],
  [word("frisch|fresc|frais"), "Fresh"],
  [word("chypre|chipre|cyprus"), "Chypre"],
];

/** The first family it names; null when it names none we know. */
export function familyOf(text: string): string | null {
  const slug = slugOf(text);
  for (const families of [CLEAR, VAGUE]) {
    const [first] = families
      .map(([pattern, family]) => ({ at: slug.search(pattern), family }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at);
    if (first) return first.family;
  }
  return null;
}

/** The family written right after `label`, to spread into what was read. */
export function familyIn(html: string, label: RegExp): { family?: string } {
  const text = decodeEntities(html.replace(/<[^>]*>/g, "|"))
    .replace(/\s+/g, " ");
  const found = label.exec(text);
  if (!found) return {};
  const [, said] = text.slice(found.index + found[0].length)
    .match(/^[\s|:]*([^|]{1,60})/) ?? [];
  const family = said && familyOf(said);
  return family ? { family } : {};
}
