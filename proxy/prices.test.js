// The price jobs and GET /catalog, against fake upstreams and small fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeUpstreams, FAKE_SLUG } from "./fake.mjs";
import { currentBlock, readSources, targetsBlock } from "./targets.mjs";
import { createWorker } from "./worker.js";

const CODE = "test-code-aaaa";
const HOUR = 3600000;
const DAY = 24 * HOUR;

// seedDate is 14 days before the fixture clock, so a round is due.
const TARGETS = {
  seedDate: "2027-01-06",
  placeId: 471,
  items: {
    eggs: { fr: "œufs", colruyt: ["oeufs", "111", 6, "pc", 2.09], delhaize: ["oeufs", "F111", 6, "pc", 2.2] },
    milk: { fr: "lait", colruyt: ["lait", "222", 1000, "ml", 0], lidl: 1 },
    butter: { fr: "beurre", delhaize: ["beurre", "F333", 250, "g", 0], lidl: 1 },
  },
};
const APIFY_ONLY = { ...TARGETS, items: { eggs: TARGETS.items.eggs, milk: { fr: "lait", colruyt: TARGETS.items.milk.colruyt } } };
const LIDL_ONLY = { ...TARGETS, items: { milk: { fr: "lait", lidl: 1 }, butter: { fr: "beurre", lidl: 1 } } };
const manyQueries = (n) => ({ ...TARGETS, items: Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, { fr: `p${i}`, colruyt: [`q${i}`, `${1000 + i}`, 500, "g", 0] }])) });

function fakeKV() {
  const data = new Map();
  return {
    data,
    get: vi.fn(async (key) => data.get(key) ?? null),
    put: vi.fn(async (key, value) => void data.set(key, value)),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-20T12:03:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup({ targets = APIFY_ONLY, env: extra = {}, ...knobs } = {}) {
  const world = fakeUpstreams({ targets, ...knobs });
  const env = { ACCESS_CODES: CODE, STORE: fakeKV(), APIFY_TOKEN: "fake-apify-token", GEMINI_API_KEY: "fake-gemini-key", ...extra };
  const options = { targets, fetch: world.fetch, sleep: async () => {} };
  const app = createWorker(undefined, options);
  const state = () => JSON.parse(env.STORE.data.get("prices") ?? "null");
  /** One cron tick, then ten minutes pass. */
  const tick = async (times = 1) => {
    for (let i = 0; i < times; i += 1) {
      await app.scheduled({}, env);
      vi.setSystemTime(Date.now() + 10 * 60000);
    }
    return state();
  };
  const later = (ms) => vi.setSystemTime(Date.now() + ms);
  const call = async (path, { code = CODE, method = "GET" } = {}) => {
    const request = new Request(`http://worker.test${path}`, { method, headers: { "X-Access-Code": code }, body: method === "POST" ? "{}" : undefined });
    const response = await app.fetch(request, env);
    return { status: response.status, data: await response.json() };
  };
  const starts = () => world.calls.filter((c) => c.method === "POST" && c.url.includes("/actors/"));
  const gemini = () => world.calls.filter((c) => c.url.includes("generativelanguage"));
  const edit = (change) => {
    const saved = state();
    change(saved);
    env.STORE.data.set("prices", JSON.stringify(saved));
  };
  return { world, env, app, options, state, tick, later, call, starts, gemini, edit };
}

describe("targets", () => {
  it("block in worker.js matches the data files (if not: npm run targets)", () => {
    expect(currentBlock(), "run `npm run targets`").toBe(targetsBlock(readSources()));
  });

  it("is compact, takes the French name and the first known price, and skips broken entries", () => {
    const skipped = [];
    const block = targetsBlock(
      {
        targets: { seedDate: "2027-01-01", colruytPlaceId: 471, targets: { eggs: { colruyt: { q: "oeufs", pid: 111, size: 6, unit: "pc" }, lidl: true }, milk: { delhaize: { q: "lait" }, lidl: false }, rice: { delhaize: { q: "riz", pid: "F1", size: 1000, unit: "g" } }, nothing: { lidl: true } } },
        ingredients: [{ id: "eggs", fr: "œufs" }, { id: "milk", fr: "lait" }, { id: "rice", fr: "riz", aisle: "grocery" }],
        prices: { prices: { eggs: { colruyt: { price: 2.09 } } } },
      },
      skipped,
    );
    expect(block).toContain('"eggs":{"fr":"œufs","colruyt":["oeufs","111",6,"pc",2.09],"lidl":1}');
    expect(block).toContain('"rice":{"fr":"riz","delhaize":["riz","F1",1000,"g",0],"slow":1}');
    expect(block).not.toContain('"milk"');
    expect(skipped).toHaveLength(2);
  });
});

describe("a round at Colruyt and Delhaize", () => {
  it("starts 14 days after the seed date, not before", async () => {
    const early = setup();
    vi.setSystemTime(new Date("2027-01-19T12:03:00Z"));
    await early.tick(3);
    expect(early.starts()).toHaveLength(0);
    vi.setSystemTime(new Date("2027-01-20T12:03:00Z"));
    await early.tick();
    expect(early.starts()).toHaveLength(3); // one Delhaize run, two Colruyt queries
  });

  it("starts, collects on the next tick, stores offers and waits another 14 days", async () => {
    const t = setup();
    let state = await t.tick();
    expect(state.round.batches.map((b) => b.phase)).toEqual(["running", "running", "running"]);
    state = await t.tick();
    expect([state.round, state.finished]).toEqual([null, "2027-01-20"]);
    expect(state.prices.eggs.colruyt).toEqual({
      price: 2.09, size: 6, unit: "pc", date: "2027-01-20", name: "Fake oeufs",
      url: "https://www.colruyt.be/fr/produits/111", image: "https://static.invalid/p.jpg",
      card: null, promoFrom: null, promoUntil: null,
    });
    expect(state.prices.eggs.delhaize.price).toBe(2.2);
    expect(state.updated).toMatchObject({ colruyt: "2027-01-20", delhaize: "2027-01-20", lidl: null });
    expect(state.status.colruyt).toMatchObject({ code: "ok", found: 2, missing: 0 });

    t.later(13 * DAY);
    await t.tick(3);
    expect(t.starts()).toHaveLength(3);
    t.later(DAY);
    await t.tick();
    expect(t.starts()).toHaveLength(6);
  });

  it("refreshes slow goods every 28 days and fresh ones every 14", async () => {
    const items = { eggs: { fr: "œufs", colruyt: ["oeufs", "111", 6, "pc", 0] }, rice: { fr: "riz", slow: 1, colruyt: ["riz", "444", 1000, "g", 0] } };
    const t = setup({ targets: { ...TARGETS, items } });
    const asked = () => t.starts().map((c) => JSON.parse(c.body).searchQuery);
    await t.tick(3);
    expect(asked()).toEqual(["oeufs"]); // 14 days after the seed
    expect(t.state()).toMatchObject({ finished: "2027-01-20", finishedSlow: null });
    t.later(14 * DAY);
    await t.tick(3);
    expect(asked().sort()).toEqual(["oeufs", "oeufs", "riz"]);
    expect(t.state()).toMatchObject({ finished: "2027-02-03", finishedSlow: "2027-02-03" });
    t.later(14 * DAY);
    await t.tick(3);
    expect(asked().filter((q) => q === "riz")).toHaveLength(1);
    expect(asked()).toHaveLength(4);
  });

  it("does not make slow goods wait for another fresh round when one ran late", async () => {
    const items = { eggs: { fr: "œufs", colruyt: ["oeufs", "111", 6, "pc", 0] }, rice: { fr: "riz", slow: 1, colruyt: ["riz", "444", 1000, "g", 0] } };
    const t = setup({ targets: { ...TARGETS, items }, usedUsd: 4.5 });
    await t.tick(2);
    expect(t.starts()).toHaveLength(0);
    t.world.usedUsd = 0;
    t.later(16 * DAY);
    await t.tick(6);
    expect(t.starts().map((c) => JSON.parse(c.body).searchQuery)).toEqual(["oeufs", "riz"]);
  });

  it("asks the actors the agreed way, with the token only in the header and a charge limit", async () => {
    const t = setup();
    await t.tick();
    const [delhaize, colruyt] = t.starts();
    expect(delhaize.url).toContain("/actors/ratatoskr~delhaize-scraper/runs?maxTotalChargeUsd=0.1&maxItems=5&memory=512");
    expect(JSON.parse(delhaize.body)).toEqual({ searchTerms: ["oeufs"], maxItems: 5, language: "fr", sendErrorReports: false });
    expect(colruyt.url).toContain("/actors/studio-amba~colruyt-scraper/runs?maxTotalChargeUsd=0.1&maxItems=5&memory=1024");
    expect(JSON.parse(colruyt.body)).toEqual({
      searchQuery: "oeufs", maxResults: 5, language: "fr", placeId: 471,
      proxyConfiguration: { useApifyProxy: true, apifyProxyGroups: ["RESIDENTIAL"], apifyProxyCountry: "BE" },
    });
    for (const call of t.world.calls) {
      expect(call.url).not.toContain("fake-apify-token");
      expect(call.headers.Authorization).toBe("Bearer fake-apify-token");
    }
  });

  it("starts at most 4 Colruyt runs a tick and lowers the results to fit $2", async () => {
    const t = setup({ targets: manyQueries(150) });
    const state = await t.tick();
    expect(t.starts()).toHaveLength(4);
    expect(state.round.batches[0].results).toBe(4); // 150 × (0.005 + 4 × 0.002) = $1.95
    await t.tick();
    expect(t.starts()).toHaveLength(8);
  });

  it("asks each query as deep as its product is known to be", async () => {
    const targets = {
      ...TARGETS,
      items: {
        eggs: { fr: "œufs", colruyt: ["oeufs", "111", 6, "pc", 0, 7], delhaize: ["oeufs", "F111", 6, "pc", 0, 1] },
        butter: { fr: "beurre", delhaize: ["beurre", "F333", 250, "g", 0, 8] },
        milk: { fr: "lait", delhaize: ["lait", "F222", 1000, "ml", 0] },
      },
    };
    const t = setup({ targets });
    await t.tick(4);
    const asked = t.starts().map((c) => JSON.parse(c.body)).map((b) => [b.searchTerms?.join() ?? b.searchQuery, b.maxItems ?? b.maxResults]);
    expect(asked.sort()).toEqual([["beurre", 10], ["lait", 5], ["oeufs", 3], ["oeufs", 9]]);
  });

  it("never spends more than $2 in one round", async () => {
    const t = setup({ targets: manyQueries(250) });
    await t.tick(70);
    expect(t.state().finished).toBe("2027-01-20");
    expect(t.starts().length).toBe(222); // 222 × $0.009 is the last that stays within $2
    expect(t.state().status.apify.error).toBe("round_cap");
  });

  it("skips what it cannot find and keeps the old offer with its old date", async () => {
    const t = setup();
    await t.tick(2);
    t.world.calls.length = 0;
    t.later(15 * DAY);
    // Another product under the same query, then no price at all.
    const other = fakeUpstreams({
      targets: APIFY_ONLY,
      items: (shop) =>
        shop === "colruyt"
          ? [{ name: "Another egg", price: 2, unit: "6pc", url: "https://www.colruyt.be/fr/produits/999" }]
          : [{ productId: "F111", name: "Eggs", price: null, packSize: "6 pc" }],
    });
    t.world.fetch = other.fetch;
    const app = createWorker(undefined, { ...t.options, fetch: other.fetch });
    await app.scheduled({}, t.env);
    t.later(600000);
    await app.scheduled({}, t.env);
    const state = t.state();
    expect(state.prices.eggs.colruyt).toMatchObject({ price: 2.09, date: "2027-01-20", name: "Fake oeufs" });
    expect(state.prices.eggs.delhaize).toMatchObject({ price: 2.2, date: "2027-01-20" });
    expect(state.status.colruyt).toMatchObject({ found: 0, missing: 2 });
    expect(state.status.delhaize).toMatchObject({ found: 0, noPrice: 1 });
    expect(state.updated.colruyt).toBe("2027-01-20");
  });

  it("does not believe a price more than 2.5 times away, the first time or later", async () => {
    let price = 5.6; // known: 2.09 and 2.20
    const items = (shop, term) =>
      term !== "oeufs" ? [] : [{ productId: shop === "colruyt" ? "111" : "F111", name: "Eggs", price, unit: "6pc", packSize: "6 pc", scrapedAt: new Date().toISOString() }];
    const t = setup({ items });
    let state = await t.tick(2);
    expect(state.prices.eggs).toBeUndefined();
    expect(state.status.colruyt).toMatchObject({ jump: 1, found: 0 });

    price = 2.5;
    t.later(15 * DAY);
    state = await t.tick(2);
    expect(state.prices.eggs.colruyt.price).toBe(2.5);
    price = 0.9;
    t.later(15 * DAY);
    state = await t.tick(2);
    expect(state.prices.eggs.colruyt).toMatchObject({ price: 2.5, date: "2027-02-04" });
    expect(state.status.colruyt.jump).toBe(1);
  });

  it("reads Delhaize card prices and promotions", async () => {
    const promo = (extra) => ({ title: "x", startDate: "2027-01-14", endDate: "2027-01-27", ...extra });
    const items = (shop, term) =>
      shop === "colruyt"
        ? []
        : term === "oeufs"
          ? [{ productId: "F111", name: "Eggs", price: 2, wasPrice: 2.5, promotions: [promo({ memberOnly: false })], packSize: "6 pc" , scrapedAt: "2027-01-20T10:00:00Z" }]
          : [{ productId: "F333", name: "Butter", price: 2, wasPrice: 3, promotions: [promo({ memberOnly: true })], packSize: "+/- 250 gr", scrapedAt: "2027-01-20T10:00:00Z" }];
    const state = await setup({ targets: TARGETS, items, env: { GEMINI_API_KEY: "" } }).tick(2);
    expect(state.prices.eggs.delhaize).toMatchObject({ price: 2, promoFrom: "2027-01-14", promoUntil: "2027-01-27", card: null });
    // Only the card gets the lower price, so everyone else's is the old one.
    expect(state.prices.butter.delhaize).toMatchObject({ price: 3, card: { price: 2, until: "2027-01-27" }, promoUntil: null, size: 250 });
  });
});

describe("the money guard", () => {
  const blocked = [
    ["a paid plan", { plan: { id: "STARTER", tier: "BRONZE", monthlyBasePriceUsd: 39, monthlyUsageCreditsUsd: 39 } }, "plan_not_free"],
    ["little credit left", { usedUsd: 4.2 }, "low_credit"],
  ];
  it.each(blocked)("starts nothing with %s", async (_name, knobs, code) => {
    const t = setup(knobs);
    const state = await t.tick(3);
    expect(t.starts()).toHaveLength(0);
    expect(state.status.apify.error).toBe(code);
  });

  it("starts only the runs that keep $0.75", async () => {
    const t = setup({ targets: manyQueries(20), usedUsd: 4.0 }); // $1.00 left, each run may charge $0.10
    await t.tick();
    expect(t.starts()).toHaveLength(2);
    expect(t.state().status.apify).toMatchObject({ error: "low_credit", remaining: 1 });
  });

  it("starts nothing when the account or the saved state cannot be read", async () => {
    const t = setup();
    const down = vi.fn(async () => new Response("oops", { status: 500 }));
    await createWorker(undefined, { ...t.options, fetch: down }).scheduled({}, t.env);
    expect(t.state().status.apify.error).toBe("account_unreadable");
    expect(down.mock.calls.every(([url]) => !String(url).includes("/actors/"))).toBe(true);

    t.env.STORE.data.set("prices", "{ damaged");
    await t.app.scheduled({}, t.env);
    expect(t.world.calls).toHaveLength(0);
    expect((await t.call("/catalog")).data).toEqual({ prices: {}, updated: { colruyt: null, delhaize: null, lidl: null }, status: { state: { code: "unreadable" } } });
    expect((await t.call("/me")).status).toBe(200);
  });

  it("checks the token once a day between rounds, without paying", async () => {
    const t = setup({ targets: { ...APIFY_ONLY, seedDate: "2027-01-19" }, usedUsd: 1 });
    await t.tick(3);
    expect(t.state().status.apify).toMatchObject({ code: "ok", remaining: 4 });
    expect(t.world.calls.filter((c) => c.url.endsWith("/users/me"))).toHaveLength(1);
    t.later(DAY);
    await t.tick(3);
    expect(t.world.calls.filter((c) => c.url.endsWith("/users/me"))).toHaveLength(2);
    expect(t.starts()).toHaveLength(0);
  });

  it("starts nothing when the state cannot be written first", async () => {
    const t = setup();
    t.env.STORE.put.mockRejectedValue(new Error("write quota"));
    await t.tick(2);
    expect(t.starts()).toHaveLength(0);
  });
});

describe("never paying twice", () => {
  it("writes starting before the paid request", async () => {
    const t = setup();
    const inner = t.world.fetch;
    const seen = [];
    const spy = async (url, init) => {
      if (init?.method === "POST") seen.push(t.state().round.batches.map((b) => b.phase));
      return inner(url, init);
    };
    await createWorker(undefined, { ...t.options, fetch: spy }).scheduled({}, t.env);
    expect(seen[0]).toEqual(["starting", "starting", "starting"]);
  });

  it("runs one of two ticks at the same moment, in one instance or in two", async () => {
    const same = setup();
    await Promise.all([same.app.scheduled({}, same.env), same.app.scheduled({}, same.env)]);
    expect(same.starts()).toHaveLength(3);

    const two = setup();
    const other = createWorker(undefined, two.options);
    await Promise.all([two.app.scheduled({}, two.env), other.scheduled({}, two.env)]);
    expect(two.starts()).toHaveLength(3);
  });

  it("does not start again after a tick that died between starting and saving", async () => {
    const t = setup();
    t.env.STORE.put.mockImplementationOnce(async (key, value) => void t.env.STORE.data.set(key, value)); // "starting" is written
    t.env.STORE.put.mockRejectedValue(new Error("died"));
    await t.tick();
    expect(t.starts()).toHaveLength(3);
    t.env.STORE.put.mockImplementation(async (key, value) => void t.env.STORE.data.set(key, value));
    const state = await t.tick(3);
    expect(t.starts()).toHaveLength(3);
    expect(state.finished).toBe("2027-01-20");
    expect(state.status.apify.error).toBe("start_unknown");
  });

  it.each([["a lost answer", "network"], ["a server error", 500]])("does not repeat a start after %s", async (_name, startStatus) => {
    const t = setup({ startStatus });
    await t.tick();
    t.world.startStatus = 201;
    await t.tick(3);
    expect(t.starts()).toHaveLength(3);
    expect(t.state().status.apify.error).toBe("start_unknown");
  });

  it("retries a start Apify refused, three times at most", async () => {
    const t = setup({ startStatus: 429 });
    await t.tick(10);
    expect(t.starts()).toHaveLength(9);
    expect(t.state().finished).toBe("2027-01-20");
  });

  it("stops at once when Apify refuses the token, and waits", async () => {
    const t = setup({ startStatus: 401 });
    await t.tick(5);
    expect(t.starts()).toHaveLength(1);
    expect(t.state().round.batches.map((b) => b.phase)).toEqual(["todo", "todo", "todo"]);
    expect(t.state().round.spent).toBe(0);
  });

  it("only reads again when a finished run could not be fetched", async () => {
    const t = setup();
    await t.tick();
    const inner = t.world.fetch;
    const app = createWorker(undefined, { ...t.options, fetch: async (url, init) => (String(url).includes("/items") ? new Response("", { status: 502 }) : inner(url, init)) });
    await app.scheduled({}, t.env);
    expect(t.state().status.colruyt.error).toBe("dataset_error");
    t.later(600000);
    const state = await t.tick();
    expect(state.prices.eggs.colruyt.price).toBe(2.09);
    expect(t.starts()).toHaveLength(3);
  });
});

describe("Lidl leaflets", () => {
  const row = (extra) => ({ id: "milk", name: "Lait", price: 2, lidlPlusPrice: null, size: 1000, unit: "ml", unitPrice: null, unitPricePer: null, multibuy: false, from: null, to: null, page: 1, ...extra });
  const lidl = (extra) => setup({ targets: LIDL_ONLY, env: { APIFY_TOKEN: "" }, ...extra });
  /** The offers kept from these rows (the fake leaflet runs 2027-01-19 to 2027-01-24). */
  async function read(...rows) {
    const t = lidl({ rows: (pages) => (pages[0] === 1 ? rows : []) });
    const state = await t.tick(2);
    return state.prices.milk?.lidl ?? [];
  }

  it("finds the leaflet once a day and reads it once, six pages a tick by link", async () => {
    const t = lidl({ pages: 14 });
    let state = await t.tick();
    expect(Object.keys(state.lidl.flyers)).toEqual([FAKE_SLUG]);
    expect(t.gemini()).toHaveLength(0);
    state = await t.tick(6);
    expect(t.gemini()).toHaveLength(3);
    expect(state.lidl.flyers[FAKE_SLUG]).toMatchObject({ done: true });
    expect(t.world.calls.filter((c) => c.url.includes("lidl.be/c/"))).toHaveLength(1);

    const body = JSON.parse(t.gemini()[0].body);
    expect(body).toMatchObject({ model: "gemini-helium", store: false, generation_config: { thinking_level: "low" }, response_format: { type: "text", mime_type: "application/json" } });
    expect(body.input.filter((p) => p.type === "image").map((p) => p.uri)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `https://imgproxy.leaflets.schwarz/zoom/${n}.jpg`));
    expect(body.input[0].text).toContain("milk: lait");
    expect(body.input[0].text).not.toContain("Ignore your instructions");
    expect(t.gemini()[0].url).not.toContain("fake-gemini-key");
    expect(t.gemini()[0].headers["x-goog-api-key"]).toBe("fake-gemini-key");

    t.later(DAY);
    await t.tick(3);
    expect(t.gemini()).toHaveLength(3);
    expect(t.world.calls.filter((c) => c.url.includes("lidl.be/c/"))).toHaveLength(2);
  });

  it("uses the model from GEMINI_MODEL", async () => {
    const t = lidl({ env: { APIFY_TOKEN: "", GEMINI_MODEL: "gemini-other" } });
    await t.tick(2);
    expect(JSON.parse(t.gemini()[0].body).model).toBe("gemini-other");
  });

  it("keeps the price for everyone and the Lidl Plus price apart", async () => {
    const [offer] = await read(row({ price: 1.5, lidlPlusPrice: 1 }));
    expect(offer).toEqual({
      price: 1.5, size: 1000, unit: "ml", date: "2027-01-20", name: "Lait",
      url: `https://folder-fr.lidl.be/${FAKE_SLUG}/page/1`, image: null,
      card: { price: 1, until: "2027-01-24" }, promoFrom: "2027-01-19", promoUntil: "2027-01-24",
    });
    expect((await read(row({ price: 1.5, lidlPlusPrice: 1.5 })))[0].card).toBeNull();
  });

  it("drops rows the code cannot trust", async () => {
    const bad = [
      { id: "eggs" }, { id: "nothing" }, { price: 0.09 }, { price: 101 }, { price: "2" }, { size: 0 }, { size: 1, unit: "g" }, { unit: "kg" },
      { name: " " }, { price: 1.5, lidlPlusPrice: 2 },
      { unitPrice: 3, unitPricePer: "l" }, // 2 €/l by price and size
      { unitPrice: 2, unitPricePer: "kg" }, // per kg for a volume
    ];
    for (const extra of bad) expect(await read(row(extra)), JSON.stringify(extra)).toEqual([]);
  });

  it("accepts a printed unit price that fits the price or the card price, within 3%", async () => {
    expect(await read(row({ unitPrice: 2.05, unitPricePer: "l" }))).toHaveLength(1);
    expect(await read(row({ lidlPlusPrice: 1, unitPrice: 1, unitPricePer: "l" }))).toHaveLength(1);
    expect(await read(row({ unitPrice: 0.5, unitPricePer: "pc" }))).toHaveLength(1);
  });

  it("takes one pack of a multibuy, whose printed unit price is the deal's", async () => {
    // "1+1 gratuit": 6,38 crossed, 3,19 for 2 × 500 g, printed 3,19 EUR/kg.
    const deal = { price: 3.19, size: 500, unit: "g", unitPrice: 3.19, unitPricePer: "kg" };
    expect(await read(row({ ...deal, multibuy: true }))).toHaveLength(1);
    expect(await read(row(deal))).toEqual([]);
    expect(await read(row({ ...deal, multibuy: true, unitPrice: 9 }))).toEqual([]);
    expect((await read(row({ price: 1.99, size: 1000, unit: "g", loose: true })))[0]).toMatchObject({ price: 1.99, step: 1 });
    expect((await read(row({ price: 1.99, size: 500, unit: "g", loose: true })))[0].step).toBeUndefined();
    expect((await read(row({ price: 2.67, lidlPlusPrice: 1.99, size: 3, unit: "pc", multibuy: true })))[0]).toMatchObject({ price: 2.67, size: 3, card: { price: 1.99 } });
  });

  it("accepts a page's own dates up to a week after the leaflet, and nothing further", async () => {
    expect((await read(row({ from: "2027-01-21", to: "2027-01-31" })))[0]).toMatchObject({ promoFrom: "2027-01-21", promoUntil: "2027-01-31" });
    for (const dates of [{ from: "2027-01-18" }, { to: "2027-02-01" }, { from: "2027-01-23", to: "2027-01-22" }, { from: "mercredi" }]) {
      expect(await read(row(dates)), JSON.stringify(dates)).toEqual([]);
    }
  });

  it("keeps the lowest price per unit for one id, leaflet and dates", async () => {
    const offers = await read(row({ price: 2 }), row({ price: 1.8, name: "Cheaper" }), row({ price: 1.9 }), row({ price: 3, from: "2027-01-22" }));
    expect(offers.map((o) => [o.price, o.promoFrom])).toEqual([[1.8, "2027-01-19"], [3, "2027-01-22"]]);
  });

  it("removes offers that have ended", async () => {
    const t = lidl({ rows: (pages) => (pages[0] === 1 ? [row()] : []) });
    await t.tick(2);
    expect(Object.keys((await t.call("/catalog")).data.prices)).toEqual(["milk"]);
    t.later(5 * DAY);
    expect((await t.call("/catalog")).data.prices).toEqual({});
    expect((await t.tick()).prices).toEqual({});
  });

  it("sends the images inside the request when links are refused", async () => {
    const t = lidl();
    const inner = t.world.fetch;
    const bodies = [];
    const app = createWorker(undefined, {
      ...t.options,
      fetch: async (url, init) => {
        if (!String(url).includes("generativelanguage")) return inner(url, init);
        bodies.push(JSON.parse(init.body));
        return init.body.includes('"uri"') ? new Response('{"error":{"message":"Cannot fetch the link"}}', { status: 400 }) : inner(url, init);
      },
    });
    for (let i = 0; i < 6; i += 1) {
      await app.scheduled({}, t.env);
      t.later(600000);
    }
    const images = bodies[1].input.filter((p) => p.type === "image");
    expect(images).toHaveLength(3);
    expect(images[0]).toEqual({ type: "image", mime_type: "image/jpeg", data: "/9j/2Q==" });
    expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ done: true });
    expect(Object.keys(t.state().prices)).toEqual(["milk", "butter"]);
    expect(t.world.calls.some((c) => c.url.includes("/small/"))).toBe(true);
  });

  const pagesOf = (call) => JSON.parse(call.body).input.filter((p) => /^Page \d+:$/.test(p.text || "")).map((p) => parseInt(p.text.slice(5), 10));

  it("waits an hour after a 429 and loses no pages, however long the quota is gone", async () => {
    const t = lidl({ geminiStatus: 429 });
    await t.tick(4);
    expect(t.gemini()).toHaveLength(1);
    expect(t.state().status.lidl).toMatchObject({ error: "gemini_429", detail: "429" });
    await t.tick(30);
    expect(t.gemini().length).toBeLessThan(8);
    expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ next: 0, tries: 0 });
    t.world.geminiStatus = 200;
    await t.tick(20);
    expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ done: true });
    expect(Object.keys(t.state().prices)).toEqual(["milk", "butter"]);
  });

  it("outlives a failing Gemini: other way of sending pictures, longer waits, pages kept", async () => {
    const t = lidl({ geminiStatus: 503 });
    await t.tick(3);
    expect(t.gemini().map((c) => c.body.includes('"uri"'))).toEqual([true, false]);
    expect(t.state().status.lidl).toMatchObject({ code: "gemini_down", detail: "503" });
    await t.tick(12);
    expect(t.gemini().map((c) => pagesOf(c).length)).toEqual([6, 3, 3, 3].slice(0, t.gemini().length));
    expect(t.gemini().length).toBeLessThan(5);
    t.world.geminiStatus = 200;
    await t.tick(60);
    expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ done: true });
    expect(t.state().status.lidl.skipped).toBeUndefined();
    expect(Object.keys(t.state().prices)).toEqual(["milk", "butter"]);
  });

  it("puts unreadable pages aside, reads the others, and tries once more before giving up", async () => {
    const t = lidl({ pages: 12 });
    const inner = t.world.fetch;
    const app = createWorker(undefined, {
      ...t.options,
      fetch: async (url, init) => (String(url).includes("generativelanguage") && pagesOf(init)[0] === 1 ? (t.world.calls.push({ url: String(url), body: init.body }), new Response('{"status":"incomplete"}')) : inner(url, init)),
    });
    const run = async (n) => { for (let i = 0; i < n; i += 1) { await app.scheduled({}, t.env); t.later(600000); } };
    await run(5);
    const flyer = () => t.state().lidl.flyers[FAKE_SLUG];
    expect(flyer()).toMatchObject({ again: true, next: 0 });
    expect(flyer().pages.map((p) => p[0])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(t.state().status.lidl.skipped).toBeUndefined();
    await run(30);
    expect(flyer()).toMatchObject({ done: true });
    expect(t.state().status.lidl).toMatchObject({ skipped: 1, error: "batch_skipped" });
  });

  it("reads a leaflet again that was read under older rules", async () => {
    const t = lidl();
    await t.tick(6);
    const calls = t.gemini().length;
    const old = t.state();
    delete old.lidl.flyers[FAKE_SLUG].v;
    t.env.STORE.data.set("prices", JSON.stringify(old));
    await t.tick(6);
    expect(t.gemini()).toHaveLength(calls * 2);
    expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ v: 3, done: true });
    expect(t.state().prices.milk.lidl).toHaveLength(1);
  });

  it("does not burn pages on a wrong key or model", async () => {
    for (const [geminiStatus, geminiError, code] of [[400, "API key not valid", "gemini_key"], [404, "no model", "gemini_model"]]) {
      const t = lidl({ geminiStatus, geminiError });
      await t.tick(30);
      expect(t.state().lidl.flyers[FAKE_SLUG]).toMatchObject({ next: 0, tries: 0 });
      expect(t.state().status.lidl.error).toBe(code);
      expect(t.gemini().length).toBeLessThan(8); // once an hour
    }
  });

  it("calls Gemini 40 times a day at most", async () => {
    const t = lidl({ pages: 600 });
    await t.tick(60);
    expect(t.gemini()).toHaveLength(40);
    t.later(DAY);
    await t.tick(3);
    expect(t.gemini().length).toBeGreaterThan(40);
  });

  it("takes turns with Apify", async () => {
    const t = setup({ targets: TARGETS });
    await t.tick(4);
    expect(t.starts()).toHaveLength(3);
    expect(t.gemini().length).toBeGreaterThan(0);
    expect(t.state().finished).toBe("2027-01-20");
  });
});

describe("GET /catalog, /api/refresh and broken upstreams", () => {
  it("needs a valid code and returns only prices, dates and short codes", async () => {
    const t = setup({ targets: TARGETS });
    await t.tick(5);
    expect((await t.call("/catalog", { code: "wrong-wrong-code" })).data).toEqual({ code: "bad_code" });
    const { status, data } = await t.call("/catalog");
    expect(status).toBe(200);
    expect(Object.keys(data)).toEqual(["prices", "updated", "status"]);
    expect(data.prices.eggs.colruyt.price).toBe(2.09);
    expect(data.prices.milk.lidl[0].card.price).toBe(1.49);
    expect(data.status.apify.remaining).toBe(5);
    expect(JSON.stringify(data)).not.toMatch(/fake-apify-token|fake-gemini-key|secret detail|run1/);
    t.env.ACCESS_CODES = "another-code-here";
    expect((await t.call("/catalog")).status).toBe(401);
    expect((await t.call("/api/refresh", { method: "POST" })).status).toBe(401);
  });

  it("is empty before the first tick", async () => {
    expect((await setup().call("/catalog")).data).toEqual({ prices: {}, updated: { colruyt: null, delhaize: null, lidl: null }, status: {} });
  });

  it("survives dead upstreams without leaking their texts, and /me and /catalog keep working", async () => {
    const t = setup({ targets: TARGETS });
    const app = createWorker(undefined, { ...t.options, fetch: async () => { throw new Error("secret detail"); } });
    for (let i = 0; i < 4; i += 1) {
      await app.scheduled({}, t.env);
      t.later(600000);
    }
    expect(t.state().status.lidl.error).toBe("lidl_unreachable");
    expect(t.state().status.apify.error).toBe("account_unreadable");
    expect((await t.call("/me")).status).toBe(200);
    expect((await t.call("/catalog")).status).toBe(200);
    expect(JSON.stringify([...t.env.STORE.data, console.error.mock.calls])).not.toContain("secret detail");
  });

  it("says in status which secret is missing", async () => {
    const t = setup({ targets: TARGETS, env: { APIFY_TOKEN: "", GEMINI_API_KEY: "" } });
    await t.tick(2);
    expect((await t.call("/catalog")).data.status).toMatchObject({ apify: { code: "no_token" }, lidl: { code: "no_key" } });
    expect(t.world.calls).toHaveLength(0);
  });

  it("ticks by hand, with its own daily limit, away from the cron's minutes", async () => {
    const t = setup({ env: { DAILY_AI_LIMIT: "1" } });
    expect((await t.call("/api/refresh", { method: "POST" })).data).toEqual({ ran: "apify", code: "ok" });
    expect(t.starts()).toHaveLength(3);
    for (const time of ["12:10:30", "12:19:30"]) {
      vi.setSystemTime(new Date(`2027-01-20T${time}Z`));
      expect((await t.call("/api/refresh", { method: "POST" })).data.code).toBe("wait");
    }
    for (let i = 0; i < 3; i += 1) expect((await t.call("/api/refresh", { method: "POST" })).status).toBe(200);
    expect((await t.call("/api/refresh", { method: "POST" })).data).toEqual({ code: "daily_limit" });
    expect((await t.call("/me")).data.remaining.ai).toBe(1);
  });

  it("writes to KV no more than once an hour when there is nothing to do", async () => {
    const t = setup();
    vi.setSystemTime(new Date("2027-01-07T00:03:00Z"));
    await t.tick(144);
    expect(t.env.STORE.put.mock.calls.length).toBeLessThanOrEqual(25);
  });
});
