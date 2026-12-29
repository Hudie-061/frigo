// Pure price logic. A missing or expired price is "unknown", never zero.
// An item: { id, amounts: [{ qty, unit }] }. An offer: see catalog/README.md. A shop has one offer
// or several (Lidl: this week and next). Card prices never count in totals or in "cheapest".

import { PIECE_G } from "../data/pieces.js";

export const SHOPS = ["lidl", "colruyt", "delhaize"];
export const SHOP_NAMES = { lidl: "Lidl", colruyt: "Colruyt", delhaize: "Delhaize", carrefour: "Carrefour" };

const priced = (offers) => [].concat(offers || []).filter((o) => typeof o?.price === "number" && o.price > 0);

/** Lowest price per unit first; packs counted differently keep their order. */
const better = (a, b) => (a.unit === b.unit && a.size && b.size ? a.price / a.size - b.price / b.size : 0);

/** The offer that holds today, or null. Before and after its dates an offer says nothing. */
export function activeOffer(offers, today) {
  const now = priced(offers).filter((o) => !(o.promoFrom > today) && !(o.promoUntil && o.promoUntil < today));
  return now.sort(better)[0] ?? null;
}

/** The next offer that has not started yet. */
export function upcomingOffer(offers, today) {
  const later = priced(offers).filter((o) => o.promoFrom > today);
  return later.sort((a, b) => a.promoFrom.localeCompare(b.promoFrom) || better(a, b))[0] ?? null;
}

/** The lower price with the shop's card, while it lasts. */
export function cardPrice(offer, today) {
  const card = offer?.card;
  return card?.price > 0 && !(card.until && card.until < today) ? card : null;
}

export const OLD_AFTER_DAYS = 30;
export const isOld = (offer, today) => Date.parse(today) - Date.parse(offer.date) > OLD_AFTER_DAYS * 24 * 60 * 60 * 1000;

export function offerFor(prices, id, shop, today) {
  return activeOffer(prices[id]?.[shop], today);
}

/** Price per kg, per litre or per piece. */
export function unitPrice(offer) {
  if (!offer?.size) return null;
  if (offer.unit === "g") return { value: (offer.price / offer.size) * 1000, per: "kg" };
  if (offer.unit === "ml") return { value: (offer.price / offer.size) * 1000, per: "l" };
  if (offer.unit === "pc") return { value: offer.price / offer.size, per: "pc" };
  return null;
}

/** How much is needed in the offer's unit. Pieces and grams convert when the weight of a piece (or slice) is known. */
function neededIn(item, offer) {
  const piece = PIECE_G[item.id];
  return item.amounts.reduce((sum, a) => {
    if (a.unit === offer.unit) return sum + a.qty;
    if (piece && (a.unit === "pc" || a.unit === "slice") && offer.unit === "g") return sum + a.qty * piece;
    if (piece && a.unit === "g" && offer.unit === "pc") return sum + a.qty / piece;
    return sum;
  }, 0);
}

/** Whole packs to buy. Units that cannot be compared (a spoonful, a bunch) mean one pack. */
export function packsFor(item, offer) {
  return Math.max(1, Math.ceil(neededIn(item, offer) / offer.size - 1e-9));
}

/**
 * What to pay for an item. Goods sold by weight (offer.step) cost by the grams bought, in steps:
 * 1 g for loose goods, the usual pack weight otherwise. That is an estimate, the till decides.
 */
export function itemCost(item, offer) {
  if (!offer) return null;
  if (!offer.step) return Math.round(packsFor(item, offer) * offer.price * 100) / 100;
  const need = neededIn(item, offer) || PIECE_G[item.id] || offer.size;
  const grams = Math.ceil(need / offer.step - 1e-9) * offer.step;
  return Math.max(0.01, Math.round((grams / offer.size) * offer.price * 100) / 100);
}

/** The known shop where the needed packs cost least, or null when no price is known. */
export function bestOffer(item, prices, shops, today) {
  let best = null;
  for (const shop of shops) {
    const offer = offerFor(prices, item.id, shop, today);
    const cost = itemCost(item, offer);
    if (cost !== null && (!best || cost < best.cost)) best = { shop, offer, cost, packs: offer.step ? 1 : packsFor(item, offer) };
  }
  return best;
}

const sum = (values) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;

/**
 * Per shop: the total of the items with a known price, and how many that is.
 * A shop is only "cheapest" if its total is complete and there is another complete one to beat.
 */
export function basketTotals(items, prices, shops, today) {
  const rows = shops.map((shop) => {
    const found = items.map((item) => ({ item, offer: offerFor(prices, item.id, shop, today) })).filter((f) => f.offer);
    const costs = found.map((f) => itemCost(f.item, f.offer));
    return {
      shop,
      total: costs.length ? sum(costs) : null,
      known: costs.length,
      count: items.length,
      complete: items.length > 0 && costs.length === items.length,
      approx: found.some((f) => f.offer.step),
    };
  });
  const complete = rows.filter((r) => r.complete).sort((a, b) => a.total - b.total);
  const cheapest = complete.length > 1 && complete[0].total < complete[1].total ? complete[0].shop : null;
  return { rows, cheapest };
}

/** Each item at its cheapest known shop. `total` covers only the `known` items. */
export function cheapestMix(items, prices, shops, today) {
  const found = items.map((item) => bestOffer(item, prices, shops, today)).filter(Boolean);
  return {
    total: sum(found.map((f) => f.cost)),
    known: found.length,
    count: items.length,
    complete: found.length === items.length,
    approx: found.some((f) => f.offer.step),
  };
}
