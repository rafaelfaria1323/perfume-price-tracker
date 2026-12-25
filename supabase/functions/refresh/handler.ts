// POST {"perfume": 12} by a signed-in user; {"catalogue": "pc", "from": 0} by
// the schedule, which knows the secret and asks again from "next" until null.
import type { ListRead, Refreshed } from "../_shared/refresh.ts";
import type { ShopId } from "../_shared/types.ts";

export interface HandlerDeps {
  /** What the schedule sends in x-refresh-secret; "" lets nobody in. */
  secret: string;
  /** The app sends the project's public key along, whatever its format. */
  isUser(token: string, apikey: string): Promise<boolean>;
  /** Null when there is no such perfume. */
  perfume(id: number): Promise<Refreshed | null>;
  catalogue(shop: ShopId, start: number): Promise<ListRead>;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST",
  "access-control-allow-headers":
    "authorization, apikey, content-type, x-client-info",
};

const answer = (status: number, body: unknown) =>
  Response.json(body, { status, headers: CORS });

/** Compares without telling, by its time, how much was right. */
async function sameSecret(
  given: string | null,
  secret: string,
): Promise<boolean> {
  if (!given || !secret) return false;
  const digest = async (text: string) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    );
  const [a, b] = await Promise.all([digest(given), digest(secret)]);
  return a.reduce((difference, byte, i) => difference | (byte ^ b[i]), 0) === 0;
}

export const handler =
  (deps: HandlerDeps) => async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (request.method !== "POST") return answer(405, { error: "POST only" });
    try {
      const service = await sameSecret(
        request.headers.get("x-refresh-secret"),
        deps.secret,
      );
      if (!service) {
        const token = request.headers.get("authorization")?.match(
          /^Bearer (.+)$/,
        )?.[1];
        const apikey = request.headers.get("apikey");
        if (!token || !apikey || !await deps.isUser(token, apikey)) {
          return answer(401, { error: "sign in" });
        }
      }
      const asked = await request.json().catch(() => null);
      if (asked?.catalogue !== undefined) {
        if (!service) return answer(403, { error: "not for users" });
        if (asked.catalogue !== "primor" && asked.catalogue !== "pc") {
          return answer(400, { error: "unknown shop" });
        }
        const from = asked.from ?? 0;
        if (!Number.isSafeInteger(from) || from < 0) {
          return answer(400, { error: "from where?" });
        }
        return answer(200, await deps.catalogue(asked.catalogue, from));
      }
      if (!Number.isSafeInteger(asked?.perfume) || asked.perfume < 1) {
        return answer(400, { error: "which perfume?" });
      }
      const refreshed = await deps.perfume(asked.perfume);
      return refreshed
        ? answer(200, refreshed)
        : answer(404, { error: "no such perfume" });
    } catch (error) {
      console.error(error);
      return answer(500, { error: "failed" });
    }
  };
