// Alerts on the phone: what they say, and to whom they were sent.
import webpush from "web-push";
import type { Concentration, Gender, OfferType } from "./types.ts";

export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
  language: "pt" | "en";
  /** Where the app was opened: "https://…", no slash at the end. */
  app: string;
}

/** One alert for one device. */
export interface PendingPush extends Device {
  alert: number;
  perfume: number;
  brand: string | null;
  name: string;
  concentration: Concentration;
  gender: Gender;
  offerType: OfferType;
  sizeMl: number | null;
  shop: string;
  /** Without delivery when that is not known. */
  totalCents: number;
  deliveryKnown: boolean;
}

export interface PushStore {
  /** In the order of their alerts. */
  pending(): Promise<PendingPush[]>;
  markPushed(alert: number): Promise<void>;
  removeDevice(endpoint: string): Promise<void>;
}

/** Answers with the push service's HTTP status. */
export type Send = (device: Device, payload: string) => Promise<number>;

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

// As in the app (app/lib/l10n, core/formatters.dart).
const TYPES: Record<Device["language"], Record<OfferType, string>> = {
  pt: {
    bottle: "Frasco",
    tester: "Tester",
    gift_set: "Conjunto",
    refill: "Recarga",
  },
  en: {
    bottle: "Bottle",
    tester: "Tester",
    gift_set: "Gift set",
    refill: "Refill",
  },
};
const FOR = {
  pt: { m: "para homem", w: "para mulher" },
  en: { m: "for men", w: "for women" },
};
const SPACE = "\u00a0";

function price(cents: number, language: Device["language"]): string {
  const pt = language === "pt";
  const euros = String(Math.floor(cents / 100))
    .replace(/(\d)(?=(\d{3})+$)/g, `$1${pt ? SPACE : ","}`);
  const fraction = String(cents % 100).padStart(2, "0");
  return pt ? `${euros},${fraction}${SPACE}€` : `€${euros}.${fraction}`;
}

/** Declarative Web Push: iPhones show it by themselves, others by push-worker.js. */
export function message(
  push: PendingPush,
): { title: string; body: string; payload: string } {
  const { language } = push;
  const pt = language === "pt";
  // The end is what a phone cuts off.
  const title = [
    push.brand,
    push.name,
    push.concentration.replace(/\b(?!de\b)[a-z]/g, (c) => c.toUpperCase()),
    push.gender && FOR[language][push.gender],
  ].filter(Boolean).join(" ");
  const what = [
    TYPES[language][push.offerType],
    ...(push.sizeMl === null ? [] : [`${push.sizeMl}${SPACE}ml`]),
  ].join(" ");
  const delivery = push.deliveryKnown ? "" : pt ? " + portes" : " + delivery";
  const body = `${what} ${pt ? "na" : "at"} ${push.shop}: ${
    price(push.totalCents, language)
  }${delivery}`;
  return {
    title,
    body,
    payload: JSON.stringify({
      web_push: 8030,
      notification: {
        title,
        body,
        navigate: `${push.app}/#/perfume/${push.perfume}`,
        lang: pt ? "pt-PT" : "en-GB",
        tag: `alert-${push.alert}`,
      },
    }),
  };
}

export async function sendAlerts(
  store: PushStore,
  send: Send,
): Promise<{ sent: number; removed: number }> {
  const gone = new Set<string>();
  const pushed = new Set<number>();
  let sent = 0;
  for (const push of await store.pending()) {
    if (gone.has(push.endpoint)) continue;
    let status = 0;
    try {
      status = await send(push, message(push).payload);
    } catch (error) {
      console.error(`push: ${error}`);
    }
    if (status >= 200 && status < 300) {
      sent++;
      // One device is enough: trying again would tell this one twice.
      if (!pushed.has(push.alert)) await store.markPushed(push.alert);
      pushed.add(push.alert);
    } else if (status === 404 || status === 410) {
      gone.add(push.endpoint);
      await store.removeDevice(push.endpoint);
    } else if (status) {
      console.error(`push: ${new URL(push.endpoint).host} answered ${status}`);
    }
  }
  return { sent, removed: gone.size };
}

/** Encrypted for the device, signed as this app. */
export function request(
  device: Device,
  payload: string,
  keys: VapidKeys,
): { url: string; init: RequestInit } {
  const { endpoint, headers, body } = webpush.generateRequestDetails(
    {
      endpoint: device.endpoint,
      keys: { p256dh: device.p256dh, auth: device.auth },
    },
    payload,
    {
      vapidDetails: {
        subject: "https://github.com/rafaelfaria1323/perfume-price-tracker",
        ...keys,
      },
      // A price of this morning is no news tomorrow.
      TTL: 12 * 60 * 60,
      contentEncoding: "aes128gcm",
    },
  );
  const named = new Headers();
  for (const [name, value] of Object.entries(headers)) {
    // fetch counts the length itself.
    if (name.toLowerCase() !== "content-length") named.set(name, String(value));
  }
  return {
    url: endpoint,
    init: {
      method: "POST",
      headers: named,
      body: new Uint8Array(body!),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    },
  };
}
