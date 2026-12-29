import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCatalog } from "./api.js";
import { ASK_EVERY_MS, CACHE_KEY, syncPrices } from "./catalogSync.js";
import { kv } from "./db.js";
import { mergePrices } from "./prices.js";

vi.mock("./db.js", () => ({ kv: { get: vi.fn(), set: vi.fn() } }));
vi.mock("../data/prices.json", () => ({
  default: { sample: false, seedDate: "2027-01-01", prices: { eggs: { colruyt: { price: 2, size: 6, unit: "pc", date: "2027-01-01", name: "Bundled" } } } },
}));

const offer = (price, date, extra) => ({ price, size: 500, unit: "g", date, ...extra });
const week = (price, date, promoFrom, promoUntil) => offer(price, date, { promoFrom, promoUntil });

describe("overlaying the server's prices", () => {
  it("lets the newer date win per id and shop", () => {
    const bundled = { a: { colruyt: offer(1, "2027-01-05"), delhaize: offer(2, "2027-01-05") }, b: { colruyt: offer(3, "2027-01-05") } };
    const server = { a: { colruyt: offer(9, "2027-01-04"), delhaize: offer(8, "2027-01-05") }, c: { colruyt: offer(7, "2027-01-04") } };
    const out = mergePrices(bundled, server);
    expect([out.a.colruyt.price, out.a.delhaize.price, out.b.colruyt.price, out.c.colruyt.price]).toEqual([1, 8, 3, 7]);
    expect(mergePrices(bundled, undefined).a.colruyt.price).toBe(1);
  });

  it("joins Lidl's weeks and drops duplicates", () => {
    const now = week(2, "2027-01-05", "2027-01-04", "2027-01-09");
    const next = week(3, "2027-01-05", "2027-01-11", "2027-01-16");
    const other = week(4, "2027-01-05", "2027-01-04", "2027-01-09");
    const out = mergePrices({ a: { lidl: [now, other] } }, { a: { lidl: [{ ...now, date: "2027-01-06" }, next] } });
    expect(out.a.lidl.map((o) => [o.price, o.date])).toEqual([[2, "2027-01-06"], [4, "2027-01-05"], [3, "2027-01-05"]]);
    expect(mergePrices({ a: { lidl: now } }, {}).a.lidl).toHaveLength(1);
  });

  it("remembers what is sold by weight when the server sends a new price", () => {
    const url = "https://x.test/1";
    const mine = offer(2, "2027-01-05", { size: 1000, url, step: 360 });
    const step = (extra) => mergePrices({ a: { colruyt: mine } }, { a: { colruyt: offer(3, "2027-01-06", { size: 1000, url, ...extra }) } }).a.colruyt;
    expect(step({})).toMatchObject({ price: 3, step: 360 });
    expect(step({ url: "https://x.test/2" }).step).toBe(null);
    const lidl = { ...week(2, "2027-01-05", "2027-01-04", "2027-01-09"), size: 1000 };
    const joined = mergePrices({ a: { lidl: { ...lidl, step: 1 } } }, { a: { lidl: [{ ...lidl, date: "2027-01-06" }] } }).a.lidl;
    expect(joined.map((o) => [o.date, o.step])).toEqual([["2027-01-06", 1]]);
  });

  it("ignores what is not a price, and addresses that are not https", () => {
    const bad = [{ price: 0 }, { price: "2" }, { price: 2, size: 0 }, { price: 2, size: 1, unit: "kg" }, { price: 2, size: 1, unit: "g" }, null];
    for (const value of bad) expect(mergePrices({}, { a: { colruyt: value } })).toEqual({});
    const odd = offer(2, "2027-01-05", { url: "javascript:alert(1)", image: "http://x.test/a.jpg", card: { price: -1 } });
    expect(mergePrices({}, { a: { colruyt: odd } }).a.colruyt).toMatchObject({ url: null, image: null, card: null });
  });
});

describe("asking the server", () => {
  const server = { eggs: { colruyt: offer(2.5, "2027-01-15", { size: 6, unit: "pc" }) } };
  const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
  let saved;
  let store;

  beforeEach(() => {
    saved = new Map();
    store = { get: async (k) => saved.get(k) ?? null, set: async (k, v) => void saved.set(k, v) };
    kv.get.mockImplementation(store.get);
    vi.stubEnv("VITE_PROXY_URL", "worker.test");
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", vi.fn(async () => answer({ prices: server, updated: { colruyt: "2027-01-15" }, status: {} })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("asks at most every few hours and keeps the answer for later", async () => {
    await expect(syncPrices("fakecode", { store, now: 1000 })).resolves.toEqual(server);
    expect(fetch.mock.calls[0][0]).toBe("https://worker.test/catalog");
    await expect(syncPrices("fakecode", { store, now: ASK_EVERY_MS })).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    await syncPrices("fakecode", { store, now: ASK_EVERY_MS + 1000 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await getCatalog()).prices.eggs.colruyt.price).toBe(2.5);
  });

  it("starts from the bundled prices and marks only the recipes as sample", async () => {
    const data = await getCatalog();
    expect(data.prices.eggs.colruyt.name).toBe("Bundled");
    expect(data.sample).toEqual({ prices: false, recipes: true });
    expect(fetch).not.toHaveBeenCalled();
    kv.get.mockRejectedValue(new Error("no storage"));
    expect((await getCatalog()).prices.eggs.colruyt.price).toBe(2);
  });

  it("keeps what it has when offline or on any error", async () => {
    saved.set(CACHE_KEY, { askedAt: 0, prices: server });
    const later = ASK_EVERY_MS + 1;
    fetch.mockRejectedValue(new TypeError("failed"));
    vi.stubGlobal("navigator", { onLine: false });
    await expect(syncPrices("fakecode", { store, now: later })).resolves.toBeNull();
    expect(saved.get(CACHE_KEY)).toEqual({ askedAt: 0, prices: server }); // offline: asked again when back

    vi.stubGlobal("navigator", { onLine: true });
    for (const response of [answer({ code: "setup" }, 500), answer({ hello: 1 }), answer({ code: "not_found" }, 404)]) {
      saved.set(CACHE_KEY, { askedAt: 0, prices: server });
      fetch.mockResolvedValue(response);
      await expect(syncPrices("fakecode", { store, now: later })).resolves.toBeNull();
      expect(saved.get(CACHE_KEY)).toEqual({ askedAt: later, prices: server });
    }
    expect((await getCatalog()).prices.eggs.colruyt.price).toBe(2.5);
  });

  it("passes on a refused code, so the app signs out as before", async () => {
    fetch.mockResolvedValue(answer({ code: "bad_code" }, 401));
    await expect(syncPrices("fakecode", { store, now: 1 })).rejects.toMatchObject({ code: "bad_code" });
    expect(saved.size).toBe(0);
  });
});
