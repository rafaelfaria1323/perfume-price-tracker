// Against the database tool/db_test.sh leaves behind (migrations, no rows).
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  connect,
  PostgresFetchState,
  PostgresPushStore,
  PostgresStore,
} from "./postgres_store.ts";
import type { ParsedOffer } from "./shops/adapter.ts";

const url = Deno.env.get("TEST_DATABASE_URL");

Deno.test({ name: "the store, on a real database", ignore: !url }, async () => {
  const sql = connect(url!);
  const store = new PostgresStore(sql);
  const state = new PostgresFetchState(sql);
  const listed = (path: string, title: string) => ({
    url: `https://pt.primor.eu/${path}`,
    title,
    match_key: title.toLowerCase(),
    concentration: "eau de parfum" as const,
    gender: "" as const,
    offer_type: "bottle" as const,
  });
  const offer: ParsedOffer = {
    sku: "80",
    gtin: "0000000000080",
    sizeMl: 80,
    offerType: "bottle",
    priceCents: 8000,
    inStock: true,
    contents: null,
  };
  try {
    // The catalogue.
    assertEquals(await store.listCounts("primor"), { today: 0, lately: 0 });
    assertEquals(
      await store.saveCatalogue("primor", [
        listed("a", "Dior Un"),
        listed("b", "Dior Deux"),
      ]),
      2,
    );
    assertEquals(await store.listCounts("primor"), { today: 2, lately: 2 });
    await sql`update shop_products set last_listed_at = now() - interval '7 days' where title = 'Dior Deux'`;
    assertEquals(await store.listCounts("primor"), { today: 1, lately: 2 });
    assertEquals(await store.listCounts("pc"), { today: 0, lately: 0 });

    // A perfume, its page and its offers.
    const [{ id }] =
      await sql`select id::int from perfumes where name = 'Dior Un'`;
    const products = await store.productsOf(id);
    assertEquals(products?.length, 1);
    const [{ id: page, ...rest }] = products!;
    assertEquals(rest, {
      shop: "primor",
      url: "https://pt.primor.eu/a",
      title: "Dior Un",
    });
    assertEquals(await store.productsOf(999_999), null);
    assertEquals([
      await store.claimProduct(page),
      await store.claimProduct(page),
    ], ["read", "reading"]);
    const ordered = { ...offer, preOrder: true };
    assertEquals(await store.savePage(page, [ordered], true, "Dior", "Un"), id);
    const [saved] =
      await sql`select price_cents, size_ml, offer_type, gtin, pre_order from offers`;
    assertEquals({ ...saved }, {
      price_cents: 8000,
      size_ml: 80,
      offer_type: "bottle",
      gtin: "0000000000080",
      pre_order: true,
    });

    // Its notes: due, then cached; "not known" is asked again sooner.
    const perfume = {
      brand: "Dior",
      name: "Un",
      concentration: "eau de parfum" as const,
    };
    assertEquals(await store.perfumeOf(id), { ...perfume, infoDue: true });
    await store.saveInfo(id, null);
    assertEquals((await store.perfumeOf(id)).infoDue, false);
    await sql`update perfumes set info_checked_at = now() - interval '31 days'`;
    assertEquals((await store.perfumeOf(id)).infoDue, true);
    const info = {
      family: null,
      top: [],
      heart: [],
      base: [],
      notes: ["Rosa"],
      page: "https://x",
    };
    await store.saveInfo(id, info);
    await sql`update perfumes set info_checked_at = now() - interval '31 days'`;
    assertEquals((await store.perfumeOf(id)).infoDue, false);
    assertEquals(
      (await sql`select info from perfumes where id = ${id}`)[0].info,
      info,
    );

    // Scento gives no family: the shop's own.
    await store.saveFamily(page, "Petal Garden");
    assertEquals(
      (await sql`select p.scent_family from perfumes p where id = ${id}`)[0]
        .scent_family,
      "Petal Garden",
    );

    await store.markFailed(page, true);
    assertEquals(
      (await sql`select needs_review from shop_products where id = ${page}`)[0]
        .needs_review,
      true,
    );

    // What the schedule needs.
    await sql`insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a')`;
    assertEquals(await store.followedDue(), []);
    await sql`insert into follows (user_id, perfume_id) values ('00000000-0000-0000-0000-00000000000a', ${id})`;
    assertEquals(await store.followedDue(), [], "read a moment ago");
    await sql`update shop_products set retry_at = now()`;
    assertEquals(await store.followedDue(), [id]);
    await store.saveListProgress("primor", 240);
    const progress = async () => ({
      ...(await sql`select list_from, list_read_at is not null as read from shops where id = 'primor'`)[
        0
      ],
    });
    assertEquals(await progress(), { list_from: 240, read: false });
    await store.saveListProgress("primor", null);
    assertEquals(await progress(), { list_from: 0, read: true });

    // A notification.
    const push = new PostgresPushStore(sql);
    await assertRejects(() => push.keys(), Error, "vapid_public_key");
    await sql`select vault.create_secret('public', 'vapid_public_key'),
      vault.create_secret('private', 'vapid_private_key')`;
    assertEquals(await push.keys(), {
      publicKey: "public",
      privateKey: "private",
    });
    const device = {
      endpoint: "https://web.push.apple.com/x",
      p256dh: "k",
      auth: "a",
      language: "pt" as const,
      app: "https://app.example",
    };
    await sql`insert into push_devices ${
      sql({ ...device, user_id: "00000000-0000-0000-0000-00000000000a" })
    }`;
    await sql`insert into alerts (user_id, offer_id, total_cents, delivery_known)
      select user_id, offers.id, 8000, true from follows, offers`;
    const [alert] = await push.pending();
    assertEquals(alert, {
      ...device,
      alert: alert.alert,
      perfume: id,
      brand: "Dior",
      name: "Un",
      concentration: "eau de parfum",
      gender: "",
      offerType: "bottle",
      sizeMl: 80,
      shop: "Primor",
      totalCents: 8000,
      deliveryKnown: true,
      preOrder: true,
    });
    await push.markPushed(alert.alert);
    assertEquals(await push.pending(), []);
    const me = "00000000-0000-0000-0000-00000000000a";
    assertEquals(await push.deviceOf(me, device.endpoint), device);
    assertEquals(
      await push.deviceOf(me.replace(/a$/, "b"), device.endpoint),
      null,
    );
    await push.removeDevice(device.endpoint);
    assertEquals((await sql`select from push_devices`).length, 0);

    // The turns.
    assertEquals(await state.robots("primor"), null);
    await state.saveRobots("primor", "User-agent: *");
    const robots = await state.robots("primor");
    assertEquals(robots?.text, "User-agent: *");
    assert(Math.abs(Date.now() - robots!.at.getTime()) < 60_000);
    assertEquals(await state.claim("primor"), 0);
    assert(await state.claim("primor") > 0);
    await state.release("primor");
    await state.pause("primor", "HTTP 403");
    assertEquals(await state.claim("primor"), -1);
    assertEquals(await state.robots("primor"), null);
  } finally {
    await sql`truncate alerts, follows, price_points, offers, shop_products, perfumes restart identity`;
    await sql`delete from auth.users`;
    await sql`delete from vault.secrets`;
    await sql`update shops set list_from = 0, list_read_at = null`;
    await sql`update fetch_state set paused_until = null, pause_reason = null, robots = null,
      robots_at = null, free_at = now(), requests_today = 0`;
    await sql.end();
  }
});
