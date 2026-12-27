import { assertEquals } from "@std/assert";
import { handler, type HandlerDeps } from "./handler.ts";

function call(
  init: { body?: unknown; headers?: Record<string, string>; method?: string },
  deps: Partial<HandlerDeps> = {},
) {
  const method = init.method ?? "POST";
  return handler({
    secret: "s3cret",
    user: (token, apikey) =>
      Promise.resolve(token === "good" && apikey === "public" ? "me" : null),
    perfume: (id) =>
      Promise.resolve(
        id === 7
          ? { perfume: 7, shops: [{ shop: "pc", status: "fresh" }] }
          : null,
      ),
    catalogue: (_, from) =>
      Promise.resolve({ listed: 2, added: 1, next: from + 120 }),
    followed: () => Promise.resolve({ refreshed: 3, left: 0 }),
    ...deps,
  })(
    new Request("https://x.test/refresh", {
      method,
      headers: init.headers,
      body: method === "POST"
        ? typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body ?? {})
        : undefined,
    }),
  );
}
const user = { authorization: "Bearer good", apikey: "public" };
const service = { "x-refresh-secret": "s3cret" };

Deno.test("a signed-in user refreshes a perfume", async () => {
  const answer = await call({ headers: user, body: { perfume: 7 } });
  assertEquals(answer.status, 200);
  assertEquals(await answer.json(), {
    perfume: 7,
    shops: [{ shop: "pc", status: "fresh" }],
  });
  assertEquals(answer.headers.get("access-control-allow-origin"), "*");
});

Deno.test("nobody else", async () => {
  for (
    const headers of [{}, { authorization: "Bearer bad", apikey: "public" }, {
      authorization: "Bearer good",
    }, {
      authorization: "good",
    }, { "x-refresh-secret": "wrong" }]
  ) {
    const answer = await call({
      headers: headers as Record<string, string>,
      body: { perfume: 7 },
    });
    assertEquals(answer.status, 401);
    await answer.body?.cancel();
  }
});

Deno.test("only the service refreshes a catalogue", async () => {
  const body = { catalogue: "primor" };
  assertEquals((await call({ headers: user, body })).status, 403);
  const answer = await call({ headers: service, body });
  assertEquals([answer.status, await answer.json()], [200, {
    listed: 2,
    added: 1,
    next: 120,
  }]);
  const later = await call({ headers: service, body: { ...body, from: 240 } });
  assertEquals((await later.json()).next, 360);
  assertEquals(
    (await call({ headers: service, body: { ...body, from: -1 } })).status,
    400,
  );
  // Without a configured secret, no header opens the door.
  assertEquals(
    (await call({ headers: { "x-refresh-secret": "" }, body }, { secret: "" }))
      .status,
    401,
  );
});

Deno.test("only the service refreshes what is followed", async () => {
  const body = { followed: true };
  assertEquals((await call({ headers: user, body })).status, 403);
  const answer = await call({ headers: service, body });
  assertEquals([answer.status, await answer.json()], [200, {
    refreshed: 3,
    left: 0,
  }]);
});

Deno.test("what is asked must make sense", async () => {
  for (
    const body of ["{ broken", "null", {}, { perfume: "7" }, { perfume: 1.5 }, {
      perfume: -1,
    }]
  ) {
    assertEquals(
      (await call({ headers: user, body })).status,
      400,
      JSON.stringify(body),
    );
  }
  // Almacén is switched off (docs/sources.md).
  for (const catalogue of ["notino", "almacen"]) {
    assertEquals(
      (await call({ headers: service, body: { catalogue } })).status,
      400,
    );
  }
  assertEquals(
    (await call({ headers: user, body: { perfume: 8 } })).status,
    404,
  );
  for (
    const catalogue of [
      "pc",
      "cheprofumo",
      "acque",
      "liberty",
      "scentamor",
      "parfumgroup",
      "parfumdreams",
      "newscent",
      "arabicparfums",
      "perfumesclub",
      "douglas",
      "druni",
      "easycosmetic",
      "tendance",
      "beautytheshop",
      "incenza",
    ]
  ) {
    assertEquals(
      (await call({ headers: service, body: { catalogue } })).status,
      200,
    );
  }
  assertEquals((await call({ method: "GET", headers: user })).status, 405);
});

Deno.test("the browser's preflight", async () => {
  const answer = await call({ method: "OPTIONS" });
  assertEquals(answer.status, 204);
  assertEquals(
    answer.headers.get("access-control-allow-headers")?.includes(
      "authorization",
    ),
    true,
  );
});

Deno.test("an error says nothing about its cause", async () => {
  const answer = await call({ headers: user, body: { perfume: 7 } }, {
    perfume: () => Promise.reject(new Error("password is hunter2")),
  });
  assertEquals([answer.status, await answer.json()], [500, {
    error: "failed",
  }]);
});
