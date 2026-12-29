// Everything that talks to a server lives behind these async functions. Sign-in and fresh prices come
// from the Cloudflare Worker (proxy/worker.js); recipes are still sample data.
import ingredients from "../data/ingredients.json";
import recipeData from "../data/sample/recipes.json";
import priceData from "../data/prices.json";
import { kv } from "./db.js";
import { mergePrices } from "./prices.js";

export class ApiError extends Error {
  /** code: "offline", "server", "setup", or the Worker's own ("bad_code", "too_many_tries"…) */
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** Design helper: add ?demo=loading | error | offline to the address to see those states. */
export function demoState() {
  return typeof location === "undefined" ? null : new URLSearchParams(location.search).get("demo");
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Only the dev server falls back to the local Worker: a built app without an address cannot sign in.
const LOCAL = import.meta.env.DEV ? "http://localhost:8787" : "";
const TIMEOUT_MS = 15000;

export function proxyUrl(configured, fallback = "") {
  const url = String(configured || "").trim().replace(/\/+$/, "");
  if (!url) return fallback;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

async function call(code, path, method = "GET", body) {
  if (demoState() === "offline") throw new ApiError("offline");
  const base = proxyUrl(import.meta.env.VITE_PROXY_URL, LOCAL);
  if (!base) throw new ApiError("setup");
  // Same cleaning as in the Worker. A header can't carry other alphabets, and no code uses them.
  const sent = String(code || "").toLowerCase().replace(/[\s\p{Pd}]/gu, "");
  if (!/^[!-~]+$/.test(sent)) throw new ApiError("bad_code");

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let response, data;
  try {
    response = await fetch(base + path, {
      method,
      headers: { "X-Access-Code": sent, ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
      signal: abort.signal,
    });
    data = await response.json();
  } catch {
    throw new ApiError(navigator.onLine === false ? "offline" : "server");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new ApiError(typeof data?.code === "string" ? data.code : "server");
  return data;
}

/** Both /me calls answer { name, remaining }. Anything else is not our Worker. */
async function callMe(...args) {
  const me = await call(...args);
  if (me?.name !== null && typeof me?.name !== "string") throw new ApiError("server");
  return me;
}

/** Is this code valid, and who is it? name is null until one has been saved. */
export const getMe = (code) => callMe(code, "/me");

export async function saveName(code, name) {
  const clean = String(name).trim();
  if (!clean) throw new ApiError("no_name");
  return callMe(code, "/me", "PUT", { name: clean });
}

/** What the server has collected: { prices, updated, status }. */
export async function getPrices(code) {
  const data = await call(code, "/catalog");
  if (!data?.prices || typeof data.prices !== "object") throw new ApiError("server");
  return data;
}

/** Runs a Worker task. */
export const callTask = (code, task, input = {}) => call(code, `/api/${task}`, "POST", input);

/** Ingredients, recipes and prices from this device only, so it works offline and never waits. */
export async function getCatalog() {
  if (demoState() === "loading") await new Promise(() => {});
  await wait(150);
  if (demoState() === "error") throw new ApiError("server");
  const cached = await kv.get("catalog").catch(() => null);
  return {
    ingredients,
    recipes: recipeData.recipes,
    bundled: priceData.prices,
    prices: mergePrices(priceData.prices, cached?.prices),
    sample: { prices: Boolean(priceData.sample), recipes: Boolean(recipeData.sample) },
  };
}
