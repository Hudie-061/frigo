import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { createWorker } from "./worker.js";

// Obviously fake codes, for these tests only.
const CODE = "test-code-aaaa";
const OTHER = "test-code-bbbb";
const ORIGIN = "http://app.test";
const IP = "203.0.113.7";

function fakeKV() {
  const data = new Map();
  return {
    data,
    get: vi.fn(async (key) => data.get(key) ?? null),
    put: vi.fn(async (key, value) => void data.set(key, value)),
  };
}

let env;
let run;
let app;
beforeEach(() => {
  env = { ACCESS_CODES: `${CODE},\n${OTHER}`, ALLOWED_ORIGINS: `${ORIGIN}/`, STORE: fakeKV() };
  run = vi.fn(async (_env, input) => ({ echo: input }));
  app = createWorker({ echo: { kind: "ai", run } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function call(path, { code = CODE, method = "GET", body, origin = ORIGIN, ip = IP, headers = {}, target = app } = {}) {
  const all = { "CF-Connecting-IP": ip, ...headers };
  if (code !== null) all["X-Access-Code"] = code;
  if (origin) all.Origin = origin;
  const request = new Request(`http://worker.test${path}`, { method, headers: all, body: typeof body === "object" ? JSON.stringify(body) : body });
  const response = await target.fetch(request, env);
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data, headers: response.headers };
}
const post = (options) => call("/api/echo", { method: "POST", body: {}, ...options });
const rename = (name, options) => call("/me", { method: "PUT", body: { name }, ...options });

describe("access codes", () => {
  it("lets a valid code in and refuses a wrong or missing one", async () => {
    const ok = await call("/me");
    expect([ok.status, ok.data]).toEqual([200, { name: null, remaining: { ai: 40 } }]);
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(ok.headers.get("Cache-Control")).toBe("no-store");
    expect(ok.headers.get("Vary")).toBe("Origin");
    for (const code of ["nope-nope-nope", "", null]) {
      const bad = await call("/me", { code });
      expect([bad.status, bad.data]).toEqual([401, { code: "bad_code" }]);
    }
  });

  it("stops a removed code at once", async () => {
    expect((await call("/me")).status).toBe(200);
    env.ACCESS_CODES = OTHER;
    expect((await call("/me")).data).toEqual({ code: "bad_code" });
    expect((await post()).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("ignores capitals, spaces and hyphens", async () => {
    await rename("Sam");
    for (const code of ["TEST CODE AAAA", "testcodeaaaa", "Test-Code Aaaa"]) expect((await call("/me", { code })).data.name).toBe("Sam");
  });

  it("ignores codes that are too short", async () => {
    env.ACCESS_CODES = `short-1, ${CODE}`;
    expect((await call("/me", { code: "short-1" })).status).toBe(401);
    env.ACCESS_CODES = "short-1,abc";
    expect((await call("/me", { code: "short-1" })).data).toEqual({ code: "setup" });
  });

  it("says setup when the secret or the KV binding is missing", async () => {
    const full = env;
    for (const broken of [{ ACCESS_CODES: undefined }, { ACCESS_CODES: " , " }, { STORE: undefined }, { STORE: {} }]) {
      env = { ...full, ...broken };
      const answer = await call("/me");
      expect([answer.status, answer.data]).toEqual([500, { code: "setup" }]);
      expect(answer.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    }
  });
});

describe("names", () => {
  it("saves a name, knows it on a second device and renames, keeping the join date", async () => {
    expect((await rename("Sam")).data).toEqual({ name: "Sam", remaining: { ai: 40 } });
    expect((await call("/me", { ip: "198.51.100.1" })).data.name).toBe("Sam");
    expect((await call("/me", { code: OTHER })).data.name).toBeNull();
    const [key] = [...env.STORE.data.keys()];
    expect(key).toMatch(/^user:[0-9a-f]{32}$/);
    const { joinedAt } = JSON.parse(env.STORE.data.get(key));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 86400000));
    await rename("Alex");
    expect(JSON.parse(env.STORE.data.get(key))).toEqual({ name: "Alex", joinedAt });
  });

  it("cleans the name and counts 30 characters by code point", async () => {
    expect((await rename("  Jean\u0000\u202e \n\t Paul  ")).data.name).toBe("Jean Paul");
    expect((await rename("🥕".repeat(40))).data.name).toBe("🥕".repeat(30));
  });

  it("refuses an empty name", async () => {
    for (const name of ["", "   ", "\u0001\u200b", 7, null, undefined]) {
      const answer = await rename(name);
      expect([answer.status, answer.data]).toEqual([400, { code: "no_name" }]);
    }
    expect(env.STORE.put).not.toHaveBeenCalled();
  });

  it("never stores the code or the address", async () => {
    await rename("Sam");
    await post();
    await call("/me", { code: "wrong-wrong-code" });
    const stored = JSON.stringify([...env.STORE.data]).toLowerCase();
    for (const secret of [CODE, "testcodeaaaa", "wrong-wrong", "wrongwrong", IP]) expect(stored).not.toContain(secret);
  });
});

describe("origins and requests", () => {
  it("refuses another site before codes, KV or tasks, and answers preflight", async () => {
    const refused = await post({ origin: "http://evil.test" });
    expect([refused.status, refused.data]).toEqual([403, { code: "origin_not_allowed" }]);
    expect(refused.headers.get("Access-Control-Allow-Origin")).toBe("http://evil.test");
    expect(env.STORE.get).not.toHaveBeenCalled();
    expect(env.STORE.put).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();

    const preflight = await call("/me", { method: "OPTIONS", code: null });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Methods")).toBe("GET, PUT, POST, OPTIONS");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type, X-Access-Code");
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });

  it("answers 404 for unknown paths and tasks", async () => {
    for (const path of ["/", "/api/nothing", "/api/constructor", "/api/__proto__", "/api/toString"]) {
      expect((await call(path, { method: "POST", body: {} })).data).toEqual({ code: "not_found" });
    }
    expect((await call("/api/echo")).status).toBe(404);
    expect((await call("/me", { method: "POST", body: {} })).status).toBe(404);
  });

  it("has no made-up tasks in the deployed Worker", async () => {
    expect((await post({ target: worker })).status).toBe(404);
  });

  it("refuses bad JSON and large bodies", async () => {
    for (const body of ["{", "[1]", "null", "3", ""]) expect((await post({ body })).data).toEqual({ code: "bad_request" });
    const large = JSON.stringify({ text: "é".repeat(33 * 1024) }); // under 64K characters, over 64 KB
    for (const headers of [{}, { "Content-Length": "10" }]) {
      const answer = await post({ body: large, headers });
      expect([answer.status, answer.data]).toEqual([413, { code: "too_large" }]);
    }
    expect((await post({ headers: { "Content-Length": "9999999" } })).status).toBe(413);
    expect(run).not.toHaveBeenCalled();
    expect(env.STORE.put).not.toHaveBeenCalled();
  });

  it("does not leak the message of a server error", async () => {
    run.mockRejectedValueOnce(new Error("secret detail"));
    const answer = await post();
    expect([answer.status, answer.data]).toEqual([500, { code: "server" }]);
    expect(answer.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(console.error).toHaveBeenCalledWith("frigo: server error:", "secret detail");
  });
});

describe("guessing codes", () => {
  const miss = (options) => call("/me", { code: "wrong-wrong-code", ...options });

  it("blocks after 10 wrong tries without more writes, but lets a valid code through", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 10; i += 1) expect((await miss()).status).toBe(401);
    const writes = env.STORE.put.mock.calls.length;
    for (let i = 0; i < 3; i += 1) {
      const blocked = await miss();
      expect([blocked.status, blocked.data]).toEqual([429, { code: "too_many_tries" }]);
      expect(blocked.headers.get("Retry-After")).toBe("900");
    }
    expect(env.STORE.put.mock.calls.length).toBe(writes);
    expect((await call("/me")).status).toBe(200);
    expect((await miss({ ip: "198.51.100.1" })).status).toBe(401);

    vi.setSystemTime(Date.now() + 15 * 60 * 1000);
    expect((await miss()).status).toBe(401);
  });

  it("does not count an empty code", async () => {
    for (let i = 0; i < 15; i += 1) expect((await call("/me", { code: null })).status).toBe(401);
    expect(env.STORE.put).not.toHaveBeenCalled();
  });

  it("still says bad_code when KV cannot count", async () => {
    env.STORE.put.mockRejectedValue(new Error("write quota"));
    expect((await miss()).data).toEqual({ code: "bad_code" });
  });
});

describe("daily limits", () => {
  const limited = (personal, total) => Object.assign(env, { DAILY_AI_LIMIT: String(personal), DAILY_AI_TOTAL: String(total) });

  it("stops at the personal limit and starts again the next day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-01T23:00:00Z"));
    limited(2, 100);
    expect((await post({ body: { a: 1 } })).data).toEqual({ echo: { a: 1 } });
    await post();
    expect((await call("/me")).data.remaining.ai).toBe(0);
    const over = await post();
    expect([over.status, over.data]).toEqual([429, { code: "daily_limit" }]);
    expect(run).toHaveBeenCalledTimes(2);
    expect((await post({ code: OTHER })).status).toBe(200);

    vi.setSystemTime(new Date("2026-03-02T00:01:00Z"));
    expect((await call("/me")).data.remaining.ai).toBe(2);
    expect((await post()).status).toBe(200);
  });

  it("shares a total between everyone", async () => {
    limited(5, 2);
    await post();
    expect((await call("/me", { code: OTHER })).data.remaining.ai).toBe(1);
    await post({ code: OTHER });
    expect((await post()).data).toEqual({ code: "daily_total" });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("counts before the task, even when it throws", async () => {
    limited(1, 100);
    run.mockRejectedValueOnce(new Error("boom"));
    expect((await post()).status).toBe(500);
    expect((await post()).data).toEqual({ code: "daily_limit" });
  });

  it("does not let parallel calls share one count", async () => {
    limited(2, 100);
    const answers = await Promise.all([post(), post(), post(), post(), post()]);
    expect(answers.filter((a) => a.status === 200)).toHaveLength(2);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("blocks the task when a counter cannot be read or written", async () => {
    env.STORE.put.mockRejectedValueOnce(new Error("write failed"));
    expect((await post()).data).toEqual({ code: "server" });
    env.STORE.get.mockRejectedValueOnce(new Error("read failed"));
    expect((await post()).data).toEqual({ code: "server" });
    for (const key of env.STORE.data.keys()) env.STORE.data.set(key, "garbage");
    expect((await post()).data).toEqual({ code: "server" });
    expect(run).not.toHaveBeenCalled();
  });
});
