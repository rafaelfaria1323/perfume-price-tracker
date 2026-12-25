// Called by the schedule after the morning's alerts, with its secret.
import { connect, PostgresPushStore } from "../_shared/postgres_store.ts";
import { request, sendAlerts } from "../_shared/push.ts";
import { sameSecret } from "../_shared/secret.ts";

const url = Deno.env.get("SUPABASE_DB_URL");
if (!url) throw new Error("SUPABASE_DB_URL is not set");
const store = new PostgresPushStore(connect(url));

Deno.serve(async (asked) => {
  const secret = Deno.env.get("REFRESH_SECRET") ?? "";
  if (!await sameSecret(asked.headers.get("x-refresh-secret"), secret)) {
    return Response.json({ error: "not for you" }, { status: 401 });
  }
  try {
    const keys = await store.keys();
    const result = await sendAlerts(store, async (device, payload) => {
      const { url, init } = request(device, payload, keys);
      const response = await fetch(url, init);
      await response.body?.cancel();
      return response.status;
    });
    return Response.json(result);
  } catch (error) {
    console.error(error);
    return Response.json({ error: "failed" }, { status: 500 });
  }
});
