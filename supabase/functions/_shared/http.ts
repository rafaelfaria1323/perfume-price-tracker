// What the functions the app calls have in common.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST",
  "access-control-allow-headers":
    "authorization, apikey, content-type, x-client-info",
};

export const answer = (status: number, body: unknown) =>
  Response.json(body, { status, headers: CORS });

/** For a browser asking whether it may call, and for anything but a POST. */
export function notACall(request: Request): Response | null {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  return request.method === "POST" ? null : answer(405, { error: "POST only" });
}

/** The session's user, or null. The app sends the project's public key along,
 * whatever its format. */
export type UserOf = (token: string, apikey: string) => Promise<string | null>;

export async function signedIn(
  request: Request,
  userOf: UserOf,
): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)
    ?.[1];
  const apikey = request.headers.get("apikey");
  return token && apikey ? await userOf(token, apikey) : null;
}

/** Auth itself says whether the session is good, and whose it is. */
export const authUser =
  (projectUrl: string): UserOf => async (token, apikey) => {
    const response = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: { authorization: `Bearer ${token}`, apikey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    return (await response.json()).id ?? null;
  };
