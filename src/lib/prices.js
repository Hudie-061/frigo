// Bundled prices (src/data/prices.json) overlaid with what the server has collected.
import { SHOPS } from "./basket.js";

const isDay = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const day = (value) => (isDay(value) ? value : null);
const https = (value) => (typeof value === "string" && value.startsWith("https://") ? value : null);
const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

/** An offer as the app trusts it, or null: a price without a size and a date is not a price. */
export function cleanOffer(offer) {
  if (!offer || !positive(offer.price) || !positive(offer.size) || !["g", "ml", "pc"].includes(offer.unit) || !isDay(offer.date)) return null;
  return {
    price: offer.price,
    size: offer.size,
    unit: offer.unit,
    date: offer.date,
    name: typeof offer.name === "string" ? offer.name : "",
    url: https(offer.url),
    image: https(offer.image),
    card: positive(offer.card?.price) ? { price: offer.card.price, until: day(offer.card.until) } : null,
    promoFrom: day(offer.promoFrom),
    promoUntil: day(offer.promoUntil),
    step: offer.unit === "g" && positive(offer.step) ? offer.step : null,
  };
}

const offers = (value) => [].concat(value ?? []).map(cleanOffer).filter(Boolean);
const newest = (list) => list.reduce((best, o) => (o.date > best ? o.date : best), "");

/** Both lists, each offer once: the one seen last, the server's when both were seen the same day. */
function join(bundled, server) {
  const seen = new Map();
  for (const offer of [...bundled, ...server]) {
    const key = [offer.promoFrom, offer.promoUntil, offer.price, offer.size, offer.unit].join("|");
    const kept = seen.get(key);
    if (!kept || offer.date >= kept.date) seen.set(key, { ...offer, step: offer.step ?? kept?.step ?? null });
  }
  return [...seen.values()];
}

/** The server does not say what is sold by weight: the bundled offer of the same product does. */
const withStep = (theirs, mine) =>
  theirs.map((o) => {
    const same = mine.find((m) => m.url && m.url === o.url && m.size === o.size && m.unit === o.unit);
    return same ? { ...o, step: o.step ?? same.step } : o;
  });

/** Per id and shop the newer date wins; Lidl's weeks are joined. */
export function mergePrices(bundled, server) {
  const out = {};
  for (const id of new Set([...Object.keys(bundled ?? {}), ...Object.keys(server ?? {})])) {
    const shops = {};
    for (const shop of SHOPS) {
      const mine = offers(bundled?.[id]?.[shop]);
      const theirs = offers(server?.[id]?.[shop]);
      const list = shop === "lidl" ? join(mine, theirs) : theirs.length && newest(theirs) >= newest(mine) ? withStep(theirs, mine) : mine;
      if (list.length) shops[shop] = list.length > 1 || shop === "lidl" ? list : list[0];
    }
    if (Object.keys(shops).length) out[id] = shops;
  }
  return out;
}
