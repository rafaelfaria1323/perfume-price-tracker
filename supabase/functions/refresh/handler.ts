// POST {"perfume": 12} by a signed-in user; {"followed": true} and
// {"catalogue": "pc", "from": 0} by the schedule, which knows the secret.
import { answer, notACall, signedIn, type UserOf } from "../_shared/http.ts";
import type { FollowedRead, ListRead, Refreshed } from "../_shared/refresh.ts";
import { sameSecret } from "../_shared/secret.ts";
import type { ShopId } from "../_shared/types.ts";

// Not "almacen": switched off (docs/sources.md).
const SHOPS: ReadonlySet<ShopId> = new Set([
  "primor",
  "pc",
  "cheprofumo",
  "myorigines",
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
]);

export interface HandlerDeps {
  /** What the schedule sends in x-refresh-secret; "" lets nobody in. */
  secret: string;
  user: UserOf;
  /** Null when there is no such perfume. */
  perfume(id: number): Promise<Refreshed | null>;
  catalogue(shop: ShopId, start: number): Promise<ListRead>;
  followed(): Promise<FollowedRead>;
}

export const handler =
  (deps: HandlerDeps) => async (request: Request): Promise<Response> => {
    const other = notACall(request);
    if (other) return other;
    try {
      const service = await sameSecret(
        request.headers.get("x-refresh-secret"),
        deps.secret,
      );
      if (!service && !await signedIn(request, deps.user)) {
        return answer(401, { error: "sign in" });
      }
      const asked = await request.json().catch(() => null);
      if (asked?.followed !== undefined) {
        if (!service) return answer(403, { error: "not for users" });
        return answer(200, await deps.followed());
      }
      if (asked?.catalogue !== undefined) {
        if (!service) return answer(403, { error: "not for users" });
        if (!SHOPS.has(asked.catalogue)) {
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
