// POST {} by the schedule after the morning's alerts, with its secret;
// {"test": "https://…"} by a signed-in user, for a device of theirs.
import { answer, notACall, signedIn, type UserOf } from "../_shared/http.ts";
import type { TestResult } from "../_shared/push.ts";
import { sameSecret } from "../_shared/secret.ts";

export interface HandlerDeps {
  /** What the schedule sends in x-refresh-secret; "" lets nobody in. */
  secret: string;
  user: UserOf;
  alerts(): Promise<{ sent: number; removed: number }>;
  test(user: string, endpoint: string): Promise<TestResult>;
}

export const handler =
  (deps: HandlerDeps) => async (request: Request): Promise<Response> => {
    const other = notACall(request);
    if (other) return other;
    try {
      const secret = request.headers.get("x-refresh-secret");
      if (await sameSecret(secret, deps.secret)) {
        return answer(200, await deps.alerts());
      }
      const user = await signedIn(request, deps.user);
      if (!user) return answer(401, { error: "sign in" });
      const endpoint = (await request.json().catch(() => null))?.test;
      if (typeof endpoint !== "string" || !endpoint) {
        return answer(400, { error: "which device?" });
      }
      const result = await deps.test(user, endpoint);
      if (result === "sent") return answer(200, { sent: true });
      return answer(result === "failed" ? 502 : 404, { error: result });
    } catch (error) {
      console.error(error);
      return answer(500, { error: "failed" });
    }
  };
