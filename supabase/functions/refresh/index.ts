import { Fetcher } from "../_shared/fetcher.ts";
import {
  connect,
  PostgresFetchState,
  PostgresStore,
} from "../_shared/postgres_store.ts";
import {
  type Deps,
  refreshCatalogue,
  refreshFollowed,
  refreshPerfume,
} from "../_shared/refresh.ts";
import { handler } from "./handler.ts";

const env = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const sql = connect(env("SUPABASE_DB_URL"));
const fetcher = new Fetcher({
  state: new PostgresFetchState(sql),
  http: fetch,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
const deps: Deps = {
  store: new PostgresStore(sql),
  get: (source, url) => fetcher.get(source, url),
  now: Date.now,
};

/** Auth itself says whether the session is good. */
async function isUser(token: string, apikey: string): Promise<boolean> {
  const response = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, {
    headers: {
      authorization: `Bearer ${token}`,
      apikey,
    },
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel();
  return response.ok;
}

Deno.serve(handler({
  secret: Deno.env.get("REFRESH_SECRET") ?? "",
  isUser,
  perfume: (id) => refreshPerfume(id, deps),
  catalogue: (shop, from) => refreshCatalogue(shop, from, deps),
  followed: () => refreshFollowed(deps),
}));
