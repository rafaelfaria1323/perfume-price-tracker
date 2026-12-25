import { authUser } from "../_shared/http.ts";
import { connect, PostgresPushStore } from "../_shared/postgres_store.ts";
import { request, type Send, sendAlerts, sendTest } from "../_shared/push.ts";
import { handler } from "./handler.ts";

const env = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const store = new PostgresPushStore(connect(env("SUPABASE_DB_URL")));

async function sender(): Promise<Send> {
  const keys = await store.keys();
  return async (device, payload) => {
    const { url, init } = request(device, payload, keys);
    const response = await fetch(url, init);
    await response.body?.cancel();
    return response.status;
  };
}

Deno.serve(handler({
  secret: Deno.env.get("REFRESH_SECRET") ?? "",
  user: authUser(env("SUPABASE_URL")),
  alerts: async () => sendAlerts(store, await sender()),
  test: async (user, endpoint) =>
    sendTest(store, await sender(), user, endpoint),
}));
