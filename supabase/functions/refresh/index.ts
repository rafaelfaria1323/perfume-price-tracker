import { Fetcher } from "../_shared/fetcher.ts";
import { authUser } from "../_shared/http.ts";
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

// Supabase stops a worker 150 seconds after it starts, and a second request may
// reach it while it is still at the first.
const stoppedAt = Date.now() + 150_000;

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
  stoppedAt,
};

Deno.serve(handler({
  secret: Deno.env.get("REFRESH_SECRET") ?? "",
  user: authUser(env("SUPABASE_URL")),
  perfume: (id) => refreshPerfume(id, deps),
  catalogue: (shop, from) => refreshCatalogue(shop, from, deps),
  followed: () => refreshFollowed(deps),
}));
