import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callTask, getMe, proxyUrl, saveName } from "./api.js";

const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
const failing = (promise, code) => expect(promise).rejects.toMatchObject({ code });

beforeEach(() => {
  vi.stubEnv("VITE_PROXY_URL", "worker.test/");
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", vi.fn(async () => answer({ name: "Sam", remaining: { ai: 3 } })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the Worker address", () => {
  it("is trimmed and gets https, or falls back", () => {
    expect(proxyUrl("  frigo.example.test// ")).toBe("https://frigo.example.test");
    expect(proxyUrl("http://192.168.0.2:8787/")).toBe("http://192.168.0.2:8787");
    expect(proxyUrl(undefined, "")).toBe("");
    expect(proxyUrl("", "fallback")).toBe("fallback");
  });
});

describe("calls to the Worker", () => {
  it("sends the cleaned code in a header, never in the address", async () => {
    await expect(getMe(" Fake-Code AAAA ")).resolves.toMatchObject({ name: "Sam" });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://worker.test/me");
    expect(options.method).toBe("GET");
    expect(options.headers).toEqual({ "X-Access-Code": "fakecodeaaaa" });
  });

  it("sends names and tasks as JSON", async () => {
    await saveName("fakecode", "  Alex ");
    await callTask("fakecode", "recipes", { n: 1 });
    expect(fetch.mock.calls.map(([url, o]) => [url, o.method, o.body])).toEqual([
      ["https://worker.test/me", "PUT", '{"name":"Alex"}'],
      ["https://worker.test/api/recipes", "POST", '{"n":1}'],
    ]);
  });

  it("does not ask for an empty name or an impossible code", async () => {
    await failing(saveName("fakecode", "  "), "no_name");
    await failing(getMe(" - "), "bad_code");
    await failing(getMe("код-кириллицей"), "bad_code");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes on the Worker's error codes", async () => {
    for (const [status, code] of [[401, "bad_code"], [429, "too_many_tries"], [500, "setup"], [403, "origin_not_allowed"]]) {
      fetch.mockResolvedValueOnce(answer({ code }, status));
      await failing(getMe("fakecode"), code);
    }
  });

  it("calls anything unexpected a server error", async () => {
    for (const response of [answer({}, 500), new Response("<html>", { status: 502 }), new Response("<html>"), answer({ hello: 1 })]) {
      fetch.mockResolvedValueOnce(response);
      await failing(getMe("fakecode"), "server");
    }
  });

  it("tells offline from a server that does not answer", async () => {
    fetch.mockRejectedValue(new TypeError("failed to fetch"));
    await failing(getMe("fakecode"), "server");
    vi.stubGlobal("navigator", { onLine: false });
    await failing(getMe("fakecode"), "offline");
  });

  it("gives recipe writing 75 seconds", async () => {
    vi.useFakeTimers();
    let signal;
    fetch.mockImplementation((_url, options) => new Promise((_, reject) => (signal = options.signal).addEventListener("abort", () => reject(signal.reason))));
    const result = failing(callTask("fakecode", "recipes", {}), "server");
    await vi.advanceTimersByTimeAsync(74999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(signal.aborted).toBe(true);

    const other = failing(callTask("fakecode", "refresh"), "server");
    await vi.advanceTimersByTimeAsync(15000);
    await other;
  });

  it("gives up after 15 seconds", async () => {
    vi.useFakeTimers();
    fetch.mockImplementation((_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
    const result = failing(getMe("fakecode"), "server");
    await vi.advanceTimersByTimeAsync(15000);
    await result;
  });
});
