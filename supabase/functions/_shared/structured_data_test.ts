import { assertEquals } from "@std/assert";
import { gtinOf } from "./structured_data.ts";

Deno.test("a barcode written with and without its leading zero is one barcode", () => {
  assertEquals(gtinOf("888066187039"), "0888066187039");
  assertEquals(gtinOf("0888066187039"), "0888066187039");
  assertEquals(gtinOf("123"), null);
  assertEquals(gtinOf("0888066187038"), null, "a wrong check digit");
  assertEquals(gtinOf("0000000000000"), null, "a filler");
  assertEquals(gtinOf(false), null);
});
