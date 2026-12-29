// Asks the Worker for the latest prices now and then, and keeps the answer on this device.
import { getPrices } from "./api.js";
import { kv } from "./db.js";

export const ASK_EVERY_MS = 4 * 60 * 60 * 1000;
export const CACHE_KEY = "catalog";

/**
 * The server's prices when it was time to ask and it answered, otherwise null.
 * Only a refused code is thrown: any other trouble leaves the app with what it has.
 */
export async function syncPrices(code, { store = kv, now = Date.now() } = {}) {
  const cached = await store.get(CACHE_KEY).catch(() => null);
  // A time in the future means the clock was changed: ask again.
  if (cached?.askedAt <= now && now - cached.askedAt < ASK_EVERY_MS) return null;
  const remember = (value) => store.set(CACHE_KEY, value).catch(() => {});
  try {
    const { prices, updated } = await getPrices(code);
    await remember({ askedAt: now, prices, updated });
    return prices;
  } catch (error) {
    if (error.code === "bad_code") throw error;
    if (error.code !== "offline") await remember({ ...cached, askedAt: now });
    return null;
  }
}
