// The Edge Functions' own connection to the database (SUPABASE_DB_URL).
import postgres from "postgres";
import type { FetchState, Source } from "./fetcher.ts";
import type {
  Listed,
  PerfumeRow,
  Product,
  ShopStatus,
  Store,
} from "./refresh.ts";
import type { Device, PendingPush, PushStore, VapidKeys } from "./push.ts";
import type { PerfumeInfo } from "./scento.ts";
import type { ParsedOffer } from "./shops/adapter.ts";
import type { ShopId } from "./types.ts";

export type Sql = postgres.Sql;

/** Four connections: the four shops of a perfume are read side by side. */
export const connect = (url: string): Sql =>
  postgres(url, {
    max: 4,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });

export class PostgresStore implements Store {
  #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async productsOf(perfume: number): Promise<Product[] | null> {
    const rows = await this.#sql<Product[]>`
      select id::int, shop_id as shop, url, title from public.shop_products
      where perfume_id = ${perfume} order by shop_id, id`;
    return rows.length ? rows.map((row) => ({ ...row })) : null;
  }

  async claimProduct(product: number): Promise<"read" | ShopStatus> {
    const [row] = await this
      .#sql`select public.claim_product(${product}) as answer`;
    return row.answer;
  }

  async savePage(
    product: number,
    offers: ParsedOffer[],
    complete: boolean,
    brand: string,
    name: string,
  ): Promise<number> {
    const rows = offers.map((o) => ({
      sku: o.sku,
      gtin: o.gtin,
      size_ml: o.sizeMl,
      offer_type: o.offerType,
      contents: o.contents,
      price_cents: o.priceCents,
      in_stock: o.inStock,
      pre_order: o.preOrder ?? false,
    }));
    const [row] = await this.#sql`
      select public.save_page(${product}, ${
      this.#sql.json(rows)
    }, ${complete}, ${brand}, ${name})::int as id`;
    return row.id;
  }

  async saveFamily(product: number, family: string): Promise<void> {
    await this.#sql`
      update public.shop_products set family = ${family} where id = ${product}`;
  }

  async markFailed(product: number, unreadable: boolean): Promise<void> {
    await this.#sql`select public.mark_failed(${product}, ${unreadable})`;
  }

  async perfumeOf(perfume: number): Promise<PerfumeRow> {
    // Notes hardly change; a perfume Scento lacked may have been added since.
    const [row] = await this.#sql<PerfumeRow[]>`
      select coalesce(brand, '') as brand, name, concentration,
        info_checked_at is null or info_checked_at <
          now() - case when info is null then interval '30 days' else interval '90 days' end
          as "infoDue"
      from public.perfumes where id = ${perfume}`;
    return { ...row };
  }

  async saveInfo(perfume: number, info: PerfumeInfo | null): Promise<void> {
    await this.#sql`
      update public.perfumes set info_checked_at = now(),
        info = ${info && this.#sql.json({ ...info })}
      where id = ${perfume}`;
  }

  async listCounts(shop: ShopId): Promise<{ today: number; lately: number }> {
    const [row] = await this.#sql<{ today: number; lately: number }[]>`
      select count(*) filter (where last_listed_at > now() - interval '1 day')::int as today,
        count(*)::int as lately
      from public.shop_products
      where shop_id = ${shop} and last_listed_at > now() - interval '21 days'`;
    return { ...row };
  }

  async saveCatalogue(shop: ShopId, listed: Listed[]): Promise<number> {
    const rows = listed.map((l) => ({ ...l }));
    const [row] = await this.#sql`
      select public.save_catalogue(${shop}, ${this.#sql.json(rows)}) as added`;
    return row.added;
  }

  async saveListProgress(shop: ShopId, next: number | null): Promise<void> {
    await this.#sql`select public.save_list_progress(${shop}, ${next})`;
  }

  async followedDue(): Promise<number[]> {
    const rows = await this.#sql<{ id: number }[]>`
      select id::int from public.followed_due() with ordinality as due(id, place) order by place`;
    return rows.map((row) => row.id);
  }
}

export class PostgresPushStore implements PushStore {
  #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async pending(): Promise<PendingPush[]> {
    const rows = await this.#sql<PendingPush[]>`
      select alert::int, perfume::int, brand, name, gender, concentration, offer_type as "offerType", size_ml as "sizeMl",
        shop, total_cents as "totalCents", delivery_known as "deliveryKnown",
        endpoint, p256dh, auth, language, app, pre_order as "preOrder"
      from public.pending_pushes() with ordinality as p(alert, perfume, brand, name, gender, concentration, offer_type,
        size_ml, shop, total_cents, delivery_known, endpoint, p256dh, auth, language, app, pre_order, place)
      order by place`;
    return rows.map((row) => ({ ...row }));
  }

  async markPushed(alert: number): Promise<void> {
    await this
      .#sql`update public.alerts set pushed_at = now() where id = ${alert}`;
  }

  async deviceOf(user: string, endpoint: string): Promise<Device | null> {
    const [device] = await this.#sql<Device[]>`
      select endpoint, p256dh, auth, language, app from public.push_devices
      where endpoint = ${endpoint} and user_id = ${user}`;
    return device ? { ...device } : null;
  }

  async removeDevice(endpoint: string): Promise<void> {
    await this
      .#sql`delete from public.push_devices where endpoint = ${endpoint}`;
  }

  async keys(): Promise<VapidKeys> {
    const rows = await this.#sql<{ name: string; value: string }[]>`
      select name, decrypted_secret as value from vault.decrypted_secrets
      where name in ('vapid_public_key', 'vapid_private_key')`;
    const key = (name: string) => {
      const row = rows.find((row) => row.name === name);
      if (!row) throw new Error(`${name} is not in Vault: run Deploy again`);
      return row.value;
    };
    return {
      publicKey: key("vapid_public_key"),
      privateKey: key("vapid_private_key"),
    };
  }
}

export class PostgresFetchState implements FetchState {
  #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async claim(source: Source): Promise<number> {
    const [row] = await this.#sql`select public.claim_fetch(${source}) as wait`;
    return row.wait;
  }

  async release(source: Source): Promise<void> {
    await this.#sql`select public.release_fetch(${source})`;
  }

  async pause(source: Source, reason: string): Promise<void> {
    await this.#sql`select public.pause_source(${source}, ${reason})`;
  }

  async robots(source: Source): Promise<{ text: string; at: Date } | null> {
    const [row] = await this.#sql<{ text: string; at: Date }[]>`
      select robots as text, robots_at as at from public.fetch_state
      where source = ${source} and robots is not null`;
    return row ? { ...row } : null;
  }

  async saveRobots(source: Source, text: string): Promise<void> {
    await this.#sql`
      update public.fetch_state set robots = ${text}, robots_at = now() where source = ${source}`;
  }
}
