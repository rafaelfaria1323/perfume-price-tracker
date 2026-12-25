import { assertEquals } from "@std/assert";
import { decodeEntities } from "./html.ts";

Deno.test("entities, named and numbered", () => {
  assertEquals(
    decodeEntities(
      "lanc&ocirc;me L&#39;Id&eacute;al &Ccedil;a &#xE7; 3 &amp; 4&nbsp;ml",
    ),
    "lancôme L'Idéal Ça ç 3 & 4 ml",
  );
  assertEquals(
    decodeEntities("A & B &unknown; &#9999999;"),
    "A & B &unknown; &#9999999;",
  );
});
