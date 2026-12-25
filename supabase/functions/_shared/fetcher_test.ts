import { assertEquals, assertRejects } from "@std/assert";
import {
  Fetcher,
  type FetchState,
  NotAllowed,
  PageGone,
  SourcePaused,
} from "./fetcher.ts";

const page = "https://pt.primor.eu/pt_pt/x-1.html";
const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, {
    headers: { "content-type": "text/html; charset=UTF-8" },
    ...init,
  });
const robots = (text = "User-agent: *\nDisallow: /private") =>
  new Response(text, { headers: { "content-type": "text/plain" } });

/** The lock as the database keeps it, with the waits it is told to give. */
class FakeState implements FetchState {
  log: string[] = [];
  waits: number[] = [];
  paused = false;
  saved: { text: string; at: Date } | null = null;
  claim() {
    if (this.paused) return Promise.resolve(-1);
    const wait = this.waits.shift() ?? 0;
    this.log.push(wait ? "wait" : "claim");
    return Promise.resolve(wait);
  }
  release() {
    this.log.push("release");
    return Promise.resolve();
  }
  pause(_: string, reason: string) {
    this.paused = true;
    this.log.push(`pause ${reason}`);
    return Promise.resolve();
  }
  robots = () => Promise.resolve(this.saved);
  saveRobots(_: string, text: string) {
    this.saved = { text, at: new Date() };
    return Promise.resolve();
  }
}

function setUp(answers: (Response | Error)[]) {
  const state = new FakeState();
  const requests: Request[] = [];
  const slept: number[] = [];
  const fetcher = new Fetcher({
    state,
    sleep: (ms) => (slept.push(ms), Promise.resolve()),
    http: (input, init) => {
      requests.push(new Request(input, init));
      const next = answers.shift();
      return next instanceof Error || !next
        ? Promise.reject(next ?? new Error("one request too many"))
        : Promise.resolve(next);
    },
  });
  return {
    state,
    requests,
    slept,
    fetcher,
    urls: () => requests.map((r) => r.url),
  };
}

Deno.test("reads robots.txt once, then the page, one at a time", async () => {
  const t = setUp([robots(), html("one"), html("two")]);
  assertEquals(await t.fetcher.get("primor", page), "one");
  assertEquals(await t.fetcher.get("primor", page), "two");
  assertEquals(t.urls(), ["https://pt.primor.eu/robots.txt", page, page]);
  assertEquals(t.state.log, [
    "claim",
    "release",
    "claim",
    "release",
    "claim",
    "release",
  ]);
  assertEquals(
    t.requests[0].headers.get("user-agent"),
    "perfume-price-tracker/0.1",
  );
});

Deno.test("reads robots.txt again after a day", async () => {
  const t = setUp([robots("User-agent: *\nDisallow: /pt_pt/")]);
  t.state.saved = { text: "", at: new Date(Date.now() - 25 * 3600_000) };
  await assertRejects(() => t.fetcher.get("primor", page), NotAllowed);
  assertEquals(t.urls(), ["https://pt.primor.eu/robots.txt"]);
});

Deno.test("waits for its turn", async () => {
  const t = setUp([html("ok")]);
  t.state.saved = { text: "", at: new Date() };
  t.state.waits = [4000, 300];
  await t.fetcher.get("primor", page);
  assertEquals(t.slept, [4000, 300]);
});

for (const status of [403, 429, 503]) {
  Deno.test(`HTTP ${status} pauses the shop, without a second try`, async () => {
    const t = setUp([html("no", { status }), html("never read")]);
    t.state.saved = { text: "", at: new Date() };
    await assertRejects(() => t.fetcher.get("primor", page), SourcePaused);
    await assertRejects(() => t.fetcher.get("primor", page), SourcePaused);
    assertEquals(t.requests.length, 1);
    assertEquals(t.state.log, ["claim", `pause HTTP ${status}`, "release"]);
  });
}

Deno.test("a refused robots.txt pauses too; a missing one allows", async () => {
  const refused = setUp([html("no", { status: 403 })]);
  await assertRejects(() => refused.fetcher.get("primor", page), SourcePaused);
  const missing = setUp([html("", { status: 404 }), html("ok")]);
  assertEquals(await missing.fetcher.get("primor", page), "ok");
  const broken = setUp([html("", { status: 500 }), html("never read")]);
  await assertRejects(() => broken.fetcher.get("primor", page));
  assertEquals(broken.requests.length, 1);
});

Deno.test("something else in place of the page pauses the shop", async () => {
  const t = setUp([
    new Response("x", { headers: { "content-type": "image/png" } }),
  ]);
  t.state.saved = { text: "", at: new Date() };
  await assertRejects(() => t.fetcher.get("primor", page), SourcePaused);
});

Deno.test("only the listed sites, over https", async () => {
  const t = setUp([]);
  for (
    const url of [
      "https://www.notino.pt/x",
      "http://pt.primor.eu/x",
      "https://pt.primor.eu.example.com/x",
      "https://pt.primor.eu:8443/x",
      "https://www.perfumesecompanhia.pt/x", // another source's
    ]
  ) await assertRejects(() => t.fetcher.get("primor", url), NotAllowed);
  assertEquals(t.requests.length, 0);
});

Deno.test("a redirect is checked like any address", async () => {
  const to = (location: string) =>
    new Response(null, { status: 302, headers: { location } });
  const away = setUp([robots(), to("https://example.com/")]);
  await assertRejects(() => away.fetcher.get("primor", page), NotAllowed);
  const hidden = setUp([robots(), to("/private/x")]);
  await assertRejects(() => hidden.fetcher.get("primor", page), NotAllowed);
  const fine = setUp([robots(), to("/pt_pt/y-2.html"), html("moved")]);
  assertEquals(await fine.fetcher.get("primor", page), "moved");
  const endless = setUp([
    robots(),
    to("/a"),
    to("/b"),
    to("/c"),
    to("/d"),
    to("/e"),
  ]);
  await assertRejects(() => endless.fetcher.get("primor", page));
  assertEquals(endless.requests.length, 5);
});

Deno.test("a page that is gone, an error and a timeout do not pause", async () => {
  const t = setUp([
    html("", { status: 404 }),
    html("", { status: 500 }),
    new DOMException("slow", "TimeoutError"),
  ]);
  t.state.saved = { text: "", at: new Date() };
  await assertRejects(() => t.fetcher.get("primor", page), PageGone);
  await assertRejects(() => t.fetcher.get("primor", page), Error, "HTTP 500");
  await assertRejects(() => t.fetcher.get("primor", page), DOMException);
  assertEquals(t.state.paused, false);
  assertEquals(
    t.state.log.filter((l) => l === "release").length,
    3,
    "always lets the next one in",
  );
});
