import { assertEquals } from "@std/assert";
import { familyIn, familyOf } from "./families.ts";

Deno.test("a shop's words for a family, in its languages", () => {
  for (
    const [text, family] of [
      ["Blumig-holzig", "Petal Garden"],
      ["Holzig-würzig", "Wood & Root"],
      ["Fruchtig-blumig", "Orchard Fruit"],
      ["Orientalisch-vanillig", "Amber & Resin"],
      ["Aldehyd Blumig", "Petal Garden"],
      ["Zitrus", "Sunlit Citrus"],
      ["Aquatisch Fougere", "Salt & Mineral"],
      ["Moschusartig", "Skin Musk"],
      ["Leder", "Smoke & Leather"],
      ["Würzig", "Spice Route"],
      ["Vanille", "Velvet Sweet"],
      ["Agrumata", "Sunlit Citrus"],
      ["Acquatica legnosa", "Salt & Mineral"],
      ["Ambrata speziata", "Amber & Resin"],
      ["orientale-legnosa", "Amber & Resin"],
      ["Cuoiata Aromatica", "Smoke & Leather"],
      ["Floral Feminino", "Petal Garden"],
      ["Cítrico", "Sunlit Citrus"],
      ["Amadeirado", "Wood & Root"],
      ["Almíscar", "Skin Musk"],
      ["Couro", "Smoke & Leather"],
      ["Oud", "Oud Court"],
      ["Notas florais", "Petal Garden"],
      ["Doce", "Velvet Sweet"],
      ["Boisé - Épicé", "Wood & Root"],
      ["Epicé sec", "Spice Route"],
      ["Hespéridé - Frais", "Sunlit Citrus"],
      ["Cuiré - Floral", "Smoke & Leather"],
      ["Ambré - Boisé", "Amber & Resin"],
      ["Fruité", "Orchard Fruit"],
      ["Vert", "Green Leaf"],
      ["Musqué", "Skin Musk"],
      ["Poudré", "Powder Veil"],
      ["Frais", "Fresh"],
    ]
  ) assertEquals(familyOf(text), family, text);
});

Deno.test("a vague word counts only when nothing says more", () => {
  assertEquals(familyOf("Aromatisch Holzig"), "Wood & Root");
  assertEquals(familyOf("Fresca aromatica"), "Fresh");
  assertEquals(familyOf("Fougère ambrata legnosa"), "Amber & Resin");
  assertEquals(familyOf("Chypre-artig-blumig"), "Petal Garden");
  assertEquals(familyOf("Chipre Feminino"), "Chypre");
  assertEquals(familyOf("Aromatisch Fougere"), "Aromatic");
});

Deno.test("no family from words that are not one", () => {
  for (const text of ["", "Eau de Cologne", "Feminino", "Cloud", "Freesia"]) {
    assertEquals(familyOf(text), null, text);
  }
});

Deno.test("the family after its label, and only there", () => {
  const label = /Duftrichtung\s*:/;
  assertEquals(
    familyIn("<li>\n<strong>Duftrichtung:</strong> Holzig</li>", label),
    { family: "Wood & Root" },
  );
  // A heading over a text, and a label with nothing after it.
  for (
    const html of [
      "<h3>Duftrichtung</h3><p>Yara ist ein blumiger Duft</p>",
      "<li>Duftrichtung:</li>",
      "<p>Blumig</p>",
      "",
    ]
  ) assertEquals(familyIn(html, label), {}, html);
  assertEquals(
    familyIn(
      "<b>Fam&iacute;lia olfativa:</b> C&iacute;trico </p>",
      /família olfativa\s*:/i,
    ),
    { family: "Sunlit Citrus" },
  );
});
