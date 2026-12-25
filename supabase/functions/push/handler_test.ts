import { assertEquals } from "@std/assert";
import type { TestResult } from "../_shared/push.ts";
import { handler } from "./handler.ts";

const phone = "https://fcm.googleapis.com/fcm/send/phone";
const asked: string[] = [];

function call(
  headers: Record<string, string>,
  body: unknown = {},
  { result = "sent" as TestResult, method = "POST" } = {},
) {
  asked.length = 0;
  return handler({
    secret: "s3cret",
    user: (token, apikey) =>
      Promise.resolve(token === "good" && apikey === "public" ? "me" : null),
    alerts:
      () => (asked.push("alerts"), Promise.resolve({ sent: 1, removed: 0 })),
    test: (
      user,
      endpoint,
    ) => (asked.push(`${user} ${endpoint}`), Promise.resolve(result)),
  })(
    new Request("https://x.test/push", {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body) : undefined,
    }),
  );
}
const user = { authorization: "Bearer good", apikey: "public" };
const service = { "x-refresh-secret": "s3cret" };

Deno.test("the schedule sends the alerts", async () => {
  const answer = await call(service);
  assertEquals(await answer.json(), { sent: 1, removed: 0 });
  assertEquals(asked, ["alerts"]);
});

Deno.test("a user tests a device of theirs, and only that", async () => {
  const answer = await call(user, { test: phone });
  assertEquals([answer.status, await answer.json()], [200, { sent: true }]);
  assertEquals(answer.headers.get("access-control-allow-origin"), "*");
  assertEquals(asked, [`me ${phone}`]);
  for (const body of [{}, null, { test: 1 }, { test: "" }]) {
    assertEquals((await call(user, body)).status, 400);
    assertEquals(asked, [], "the alerts are not theirs to send");
  }
});

Deno.test("what could not be sent", async () => {
  for (
    const [result, status] of [["unknown", 404], ["gone", 404], [
      "failed",
      502,
    ]] as const
  ) {
    const answer = await call(user, { test: phone }, { result });
    assertEquals([answer.status, await answer.json()], [status, {
      error: result,
    }]);
  }
});

Deno.test("nobody else, and the browser's question first", async () => {
  for (
    const headers of [{}, { authorization: "Bearer bad", apikey: "public" }, {
      "x-refresh-secret": "wrong",
    }]
  ) {
    const answer = await call(headers as Record<string, string>, {
      test: phone,
    });
    assertEquals([answer.status, asked], [401, []]);
  }
  assertEquals((await call({}, {}, { method: "OPTIONS" })).status, 204);
  assertEquals((await call(user, {}, { method: "GET" })).status, 405);
});
