// The only way out to the shops and to Scento. The rules are in CLAUDE.md
// ("Fetching rules"); do not loosen them without asking Rafael.
import type { ShopId } from "./types.ts";
import { robotsAllows } from "./robots.ts";

export type Source = ShopId | "scento";

const ORIGINS: Record<Source, string> = {
  primor: "https://pt.primor.eu",
  pc: "https://www.perfumesecompanhia.pt",
  cheprofumo: "https://www.cheprofumo.com",
  myorigines: "https://www.my-origines.com",
  acque: "https://acqueprofumeria.it",
  liberty: "https://libertynicheboutique.com",
  scentamor: "https://www.scentamor.de",
  parfumgroup: "https://parfumgroup.de",
  parfumdreams: "https://www.parfumdreams.pt",
  newscent: "https://www.newscent.pt",
  arabicparfums: "https://arabicparfums.com",
  perfumesclub: "https://www.perfumesclub.pt",
  douglas: "https://www.douglas.pt",
  druni: "https://www.druni.pt",
  easycosmetic: "https://www.easycosmetic.de",
  tendance: "https://www.tendance-parfums.com",
  beautytheshop: "https://www.beautytheshop.com",
  incenza: "https://www.incenza.com",
  almacen: "https://www.almacendeperfumesoutlet.com",
  scento: "https://www.scento.com",
};
const USER_AGENT = "perfume-price-tracker/0.1";
const TIMEOUT_MS = 20_000;
const ROBOTS_MAX_AGE_MS = 24 * 3600_000;
const MAX_REDIRECTS = 3;

/** The turns and pauses, kept in the database so every instance shares them. */
export interface FetchState {
  claim(source: Source): Promise<number>;
  release(source: Source): Promise<void>;
  pause(source: Source, reason: string): Promise<void>;
  robots(source: Source): Promise<{ text: string; at: Date } | null>;
  saveRobots(source: Source, text: string): Promise<void>;
}

/** The source refused us, now or in the last 24 hours. */
export class SourcePaused extends Error {
  override name = "SourcePaused";
}
/** Not one of the listed sites, or robots.txt says no. */
export class NotAllowed extends Error {
  override name = "NotAllowed";
}
/** HTTP 404 or 410. */
export class PageGone extends Error {
  override name = "PageGone";
}

interface Answer {
  body: string;
  redirect: string | null;
}

export class Fetcher {
  #state: FetchState;
  #http: typeof fetch;
  #sleep: (ms: number) => Promise<void>;

  constructor(
    deps: {
      state: FetchState;
      http: typeof fetch;
      sleep(ms: number): Promise<void>;
    },
  ) {
    this.#state = deps.state;
    this.#http = deps.http;
    this.#sleep = deps.sleep;
  }

  async get(source: Source, url: string): Promise<string> {
    let address = this.#checked(source, url);
    const rules = await this.#robots(source);
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      if (!robotsAllows(rules, address.pathname + address.search)) {
        throw new NotAllowed(`robots.txt refuses ${address.pathname}`);
      }
      const answer = await this.#request(source, address, /html|json|xml/);
      if (answer.redirect === null) return answer.body;
      address = this.#checked(source, new URL(answer.redirect, address).href);
    }
    throw new Error(`too many redirects from ${url}`);
  }

  #checked(source: Source, url: string): URL {
    const address = URL.canParse(url) ? new URL(url) : null;
    if (address?.origin !== ORIGINS[source]) {
      throw new NotAllowed(`not an address of ${source}`);
    }
    return address;
  }

  async #robots(source: Source): Promise<string> {
    const saved = await this.#state.robots(source);
    if (saved && Date.now() - saved.at.getTime() < ROBOTS_MAX_AGE_MS) {
      return saved.text;
    }
    let text: string;
    try {
      const address = new URL("/robots.txt", ORIGINS[source]);
      const answer = await this.#request(source, address, /^text\/plain/);
      if (answer.redirect !== null) throw new Error("robots.txt redirects");
      text = answer.body;
    } catch (error) {
      if (!(error instanceof PageGone)) throw error;
      text = ""; // No robots.txt: no rules.
    }
    await this.#state.saveRobots(source, text);
    return text;
  }

  async #request(
    source: Source,
    address: URL,
    expected: RegExp,
  ): Promise<Answer> {
    for (;;) {
      const wait = await this.#state.claim(source);
      if (wait < 0) throw new SourcePaused(`${source} is paused`);
      if (wait === 0) break;
      await this.#sleep(wait);
    }
    try {
      // The signal also covers reading the body.
      const response = await this.#http(address, {
        headers: { "user-agent": USER_AGENT, "accept-language": "pt-PT,pt" },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const { status } = response;
      const refused = [403, 429, 503].includes(status);
      const type = response.headers.get("content-type") ?? "";
      if (refused || (response.ok && !expected.test(type))) {
        await response.body?.cancel();
        const reason = refused
          ? `HTTP ${status}`
          : `answered ${type || "no type"}`;
        await this.#state.pause(source, reason);
        throw new SourcePaused(`${source}: ${reason}`);
      }
      if (response.ok) return { body: await response.text(), redirect: null };
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (status >= 300 && status < 400 && location) {
        return { body: "", redirect: location };
      }
      if (status === 404 || status === 410) {
        throw new PageGone(address.pathname);
      }
      throw new Error(`HTTP ${status}`);
    } finally {
      await this.#state.release(source);
    }
  }
}
