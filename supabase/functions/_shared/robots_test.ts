import { assertEquals } from "@std/assert";
import { robotsAllows } from "./robots.ts";

const pc = `User-agent: *
User-agent: Googlebot
Disallow: /*/pesquisa/
Disallow: /*pmin*
Allow: /*apmax/

User-agent: BadBot
Disallow: /`;
const primor = `User-agent: Baiduspider
Disallow: /
User-agent: *
Disallow: /*?n=
# a comment
Disallow: /*query=
Disallow: */tools/`;

Deno.test("robots.txt: product pages yes, search no", () => {
  assertEquals(
    robotsAllows(pc, "/pt/givenchy-linterdit-eau-de-parfum/67088.html"),
    true,
  );
  assertEquals(robotsAllows(pc, "/pt/pesquisa/?q=x"), false);
  assertEquals(
    robotsAllows(primor, "/pt_pt/good-girl-eau-de-parfum-111731.html"),
    true,
  );
  assertEquals(robotsAllows(primor, "/x?query=y"), false);
  assertEquals(robotsAllows(primor, "/a/tools/b"), false);
});

Deno.test("robots.txt: the longest rule wins, Allow on a tie, $ ends", () => {
  const rules =
    "User-agent: *\nDisallow: /a\nAllow: /a/b\nDisallow: /c$\nDisallow: /d\nAllow: /d\nDisallow:";
  assertEquals(robotsAllows(rules, "/a/x"), false);
  assertEquals(robotsAllows(rules, "/a/b/c"), true);
  assertEquals(robotsAllows(rules, "/c"), false);
  assertEquals(robotsAllows(rules, "/c/d"), true);
  assertEquals(robotsAllows(rules, "/d"), true);
});

Deno.test("robots.txt: rules naming us beat those for everyone", () => {
  const rules =
    "User-agent: *\nAllow: /\n\nUser-agent: Perfume-Price-Tracker\nDisallow: /";
  assertEquals(robotsAllows(rules, "/x"), false);
  assertEquals(robotsAllows("", "/x"), true);
  assertEquals(robotsAllows("User-agent: other\nDisallow: /", "/x"), true);
});
