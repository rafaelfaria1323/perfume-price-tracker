/** Compares without telling, by its time, how much was right. */
export async function sameSecret(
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
