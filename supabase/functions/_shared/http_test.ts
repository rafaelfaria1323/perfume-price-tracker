import { assertEquals } from "@std/assert";
import { authUser } from "./http.ts";

Deno.test("Auth says whose session it is", async () => {
  const asked: string[] = [];
  // The one address the tests may reach (Makefile) is the database's, so
  // Auth answers here instead of a server.
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    const headers = new Headers(init?.headers);
    asked.push(
      `${url} ${headers.get("authorization")} ${headers.get("apikey")}`,
    );
    return Promise.resolve(
      headers.get("authorization") === "Bearer good"
        ? Response.json({ id: "me", email: "a@example.com" })
        : Response.json({ msg: "expired" }, { status: 403 }),
    );
  };
  try {
    const user = authUser("https://project.example");
    assertEquals(await user("good", "public"), "me");
    assertEquals(asked, [
      "https://project.example/auth/v1/user Bearer good public",
    ]);
    assertEquals(await user("old", "public"), null);
  } finally {
    globalThis.fetch = real;
  }
});
