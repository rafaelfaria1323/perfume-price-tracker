import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import webpush from "web-push";
import {
  type Device,
  message,
  type PendingPush,
  type PushStore,
  request,
  sendAlerts,
  sendTest,
} from "./push.ts";

const phone: Device = {
  endpoint: "https://fcm.googleapis.com/fcm/send/phone",
  // A made-up browser's keys.
  p256dh:
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  language: "pt",
  app: "https://app.example",
};
const laptop: Device = {
  ...phone,
  endpoint: "https://web.push.apple.com/laptop",
  language: "en",
};
const alert = {
  alert: 1,
  perfume: 7,
  brand: "Givenchy",
  name: "L'Interdit",
  concentration: "eau de parfum" as const,
  gender: "w" as const,
  offerType: "tester" as const,
  sizeMl: 100,
  shop: "Primor",
  totalCents: 7499,
  deliveryKnown: true,
  preOrder: false,
};

function store(pending: PendingPush[]) {
  const pushed: number[] = [];
  const removed: string[] = [];
  const it: PushStore = {
    pending: () => Promise.resolve(pending),
    markPushed: (id) => (pushed.push(id), Promise.resolve()),
    removeDevice: (endpoint) => (removed.push(endpoint), Promise.resolve()),
  };
  return { it, pushed, removed };
}

Deno.test("the text: perfume, type, size, shop and total", () => {
  const text = (over: Partial<PendingPush>) => {
    const { title, body } = message({ ...alert, ...phone, ...over });
    return `${title}|${body}`;
  };
  assertEquals(
    text({ preOrder: true }).split("|")[1],
    "Tester 100\u00a0ml na Primor: 74,99\u00a0€ (pré-encomenda)",
  );
  assertEquals(
    text({ preOrder: true, language: "en" }).split("|")[1],
    "Tester 100\u00a0ml at Primor: €74.99 (pre-order)",
  );
  assertEquals(
    text({}),
    "Givenchy L'Interdit Eau de Parfum para mulher|Tester 100\u00a0ml na Primor: 74,99\u00a0€",
  );
  assertEquals(
    text({ deliveryKnown: false, offerType: "bottle" }),
    "Givenchy L'Interdit Eau de Parfum para mulher|Frasco 100\u00a0ml na Primor: 74,99\u00a0€ + portes",
  );
  assertEquals(
    text({
      brand: null,
      gender: "",
      sizeMl: null,
      offerType: "gift_set",
      totalCents: 123400,
    }),
    "L'Interdit Eau de Parfum|Conjunto na Primor: 1\u00a0234,00\u00a0€",
  );
  assertEquals(
    text({ language: "en", deliveryKnown: false, offerType: "refill" }),
    "Givenchy L'Interdit Eau de Parfum for women|Refill 100\u00a0ml at Primor: €74.99 + delivery",
  );
});

Deno.test("a tap opens the perfume; the phone can show it by itself", () => {
  const { payload } = message({ ...alert, ...phone });
  assertEquals(JSON.parse(payload), {
    web_push: 8030,
    notification: {
      title: "Givenchy L'Interdit Eau de Parfum para mulher",
      body: "Tester 100\u00a0ml na Primor: 74,99\u00a0€",
      navigate: "https://app.example/#/perfume/7",
      lang: "pt-PT",
      tag: "alert-1",
    },
  });
});

Deno.test("each alert once to each device, in its language", async () => {
  const s = store([{ ...alert, ...phone }, { ...alert, ...laptop }, {
    ...alert,
    alert: 2,
    ...phone,
  }]);
  const sent: [string, string][] = [];
  const result = await sendAlerts(s.it, (device, payload) => {
    sent.push([device.endpoint, JSON.parse(payload).notification.body]);
    return Promise.resolve(201);
  });
  assertEquals(result, { sent: 3, removed: 0 });
  assertEquals(sent.length, 3);
  assertStringIncludes(sent[1][1], "at Primor");
  assertEquals(s.pushed, [1, 2]);
});

Deno.test("a device that is gone is forgotten, another error is tried again", async () => {
  for (const status of [404, 410]) {
    const s = store([{ ...alert, ...phone }, { ...alert, alert: 2, ...phone }]);
    let asked = 0;
    assertEquals(
      await sendAlerts(s.it, () => (asked++, Promise.resolve(status))),
      { sent: 0, removed: 1 },
    );
    assertEquals([asked, s.removed, s.pushed], [1, [phone.endpoint], []]);
  }
  for (
    const answer of [
      () => Promise.resolve(500),
      () => Promise.reject(new Error("offline")),
    ]
  ) {
    const s = store([{ ...alert, ...phone }]);
    assertEquals(await sendAlerts(s.it, answer), { sent: 0, removed: 0 });
    assertEquals([s.removed, s.pushed], [[], []]);
  }
});

Deno.test("a test goes to one device of who asks, and leads to the alerts", async () => {
  const removed: string[] = [];
  const devices = {
    deviceOf: (user: string, endpoint: string) =>
      Promise.resolve(
        user === "me" && endpoint === phone.endpoint ? phone : null,
      ),
    removeDevice: (
      endpoint: string,
    ) => (removed.push(endpoint), Promise.resolve()),
  };
  const sent: unknown[] = [];
  const test = (user: string, status = 201) =>
    sendTest(
      devices,
      (device, payload) => {
        sent.push([device.endpoint, JSON.parse(payload)]);
        return Promise.resolve(status);
      },
      user,
      phone.endpoint,
    );
  assertEquals(await test("me"), "sent");
  assertEquals(sent, [[phone.endpoint, {
    web_push: 8030,
    notification: {
      title: "Notificação de teste",
      body: "Funciona! Os alertas de preço chegam assim.",
      navigate: "https://app.example/#/alerts",
      lang: "pt-PT",
    },
  }]]);
  assertEquals(await test("someone else"), "unknown");
  assertEquals([sent.length, removed], [1, []]);
  assertEquals(await test("me", 500), "failed");
  assertEquals(
    await sendTest(
      devices,
      () => Promise.reject(new Error("offline")),
      "me",
      phone.endpoint,
    ),
    "failed",
  );
  assertEquals(removed, []);
  assertEquals(await test("me", 410), "gone");
  assertEquals(removed, [phone.endpoint]);
});

Deno.test("reaching one device is enough: the others are not told twice", async () => {
  const s = store([{ ...alert, ...phone }, { ...alert, ...laptop }]);
  await sendAlerts(
    s.it,
    (device) => Promise.resolve(device.language === "pt" ? 500 : 201),
  );
  assertEquals(s.pushed, [1]);
});

Deno.test("what is sent is encrypted and signed", () => {
  const keys = webpush.generateVAPIDKeys();
  const { url, init } = request(phone, '{"secret":"74,99"}', keys);
  assertEquals([url, init.method], [phone.endpoint, "POST"]);
  const headers = new Headers(init.headers);
  assertEquals(headers.get("content-encoding"), "aes128gcm");
  assertStringIncludes(headers.get("authorization")!, "vapid t=");
  assertEquals(headers.get("urgency"), "normal");
  assert(!new TextDecoder().decode(init.body as Uint8Array).includes("secret"));
});
