import { describe, expect, it } from "vitest";
import { activeOffer, basketTotals, bestOffer, cardPrice, cheapestMix, isOld, itemCost, packsFor, unitPrice, upcomingOffer } from "./basket.js";

const day = "2026-12-29";
const offer = (price, size = 500, unit = "g", extra = {}) => ({ price, size, unit, date: "2026-12-28", ...extra });
const item = (id, qty = 100, unit = "g") => ({ id, amounts: [{ qty, unit }] });

const prices = {
  a: { lidl: offer(1), colruyt: offer(2), delhaize: offer(3) },
  b: { colruyt: offer(5), delhaize: offer(4) },
};

describe("basket", () => {
  it("states how many items have a known price", () => {
    const { rows } = basketTotals([item("a"), item("b"), item("c")], prices, ["lidl", "colruyt"], day);
    expect(rows).toEqual([
      { shop: "lidl", total: 1, known: 1, count: 3, complete: false, approx: false },
      { shop: "colruyt", total: 7, known: 2, count: 3, complete: false, approx: false },
    ]);
  });

  it("never calls an incomplete total the cheapest", () => {
    const { cheapest } = basketTotals([item("a"), item("b")], prices, ["lidl", "colruyt", "delhaize"], day);
    expect(cheapest).not.toBe("lidl");
    expect(cheapest).toBe(null); // colruyt and delhaize both cost 7
  });

  it("names the cheapest only among two or more complete baskets", () => {
    const two = { x: { colruyt: offer(2), delhaize: offer(3) } };
    expect(basketTotals([item("x")], two, ["colruyt", "delhaize"], day).cheapest).toBe("colruyt");
    expect(basketTotals([item("x")], { x: { colruyt: offer(2) } }, ["colruyt", "delhaize"], day).cheapest).toBe(null);
  });

  it("gives no total rather than zero when nothing is priced", () => {
    expect(basketTotals([item("c")], prices, ["lidl"], day).rows[0].total).toBe(null);
    expect(basketTotals([], prices, ["lidl"], day).rows[0].complete).toBe(false);
  });

  it("treats an ended promo as unknown", () => {
    const ended = offer(1, 500, "g", { promoUntil: "2026-12-28" });
    expect(activeOffer(ended, day)).toBe(null);
    expect(activeOffer({ ...ended, promoUntil: day }, day)).not.toBe(null);
    expect(itemCost(item("a"), activeOffer(ended, day))).toBe(null);
  });

  it("buys whole packs", () => {
    expect(packsFor(item("a", 600), offer(1))).toBe(2);
    expect(packsFor(item("a", 500), offer(1))).toBe(1);
    expect(packsFor(item("a", 3, "tbsp"), offer(1))).toBe(1); // cannot compare: one pack
    expect(itemCost(item("a", 1200), offer(1.5))).toBe(4.5);
  });

  it("counts goods sold by weight by the grams bought, not by whole kilos", () => {
    const loose = offer(2, 1000, "g", { step: 1 });
    expect(itemCost(item("courgette", 300), loose)).toBe(0.6);
    expect(itemCost(item("courgette", 2, "pc"), loose)).toBe(1); // 2 x about 250 g
    expect(itemCost(item("ginger", 1, "tsp"), loose)).toBe(0.1); // one usual piece
    expect(itemCost(item("unheard-of", 1, "tsp"), loose)).toBe(2); // nothing to go by: a kilo
    // Trays of about 360 g: 250 g takes one, 400 g two.
    const tray = offer(30.49, 1000, "g", { step: 360 });
    expect(itemCost(item("salmon", 250), tray)).toBe(10.98);
    expect(itemCost(item("salmon", 400), tray)).toBe(21.95);
    const shops = { salmon: { colruyt: tray, delhaize: offer(12, 250) } };
    expect(bestOffer(item("salmon", 250), shops, ["colruyt", "delhaize"], day)).toMatchObject({ shop: "colruyt", packs: 1, cost: 10.98 });
    expect(basketTotals([item("salmon", 250)], shops, ["colruyt", "delhaize"], day).rows.map((x) => x.approx)).toEqual([true, false]);
    expect(cheapestMix([item("salmon", 250)], shops, ["colruyt"], day).approx).toBe(true);
  });

  it("compares pieces with a pack in grams when a piece's weight is known", () => {
    expect(packsFor(item("onions", 6, "pc"), offer(1))).toBe(2); // 6 x about 120 g, packs of 500 g
    expect(packsFor(item("lemons", 200), offer(1, 1, "pc"))).toBe(2);
  });

  it("computes prices per kg, litre and piece", () => {
    expect(unitPrice(offer(2, 500, "g"))).toEqual({ value: 4, per: "kg" });
    expect(unitPrice(offer(1, 200, "ml"))).toEqual({ value: 5, per: "l" });
    expect(unitPrice(offer(2, 10, "pc"))).toEqual({ value: 0.2, per: "pc" });
  });

  it("sums the cheapest known price per item and reports coverage", () => {
    expect(cheapestMix([item("a"), item("b"), item("c")], prices, ["lidl", "colruyt", "delhaize"], day)).toEqual({ total: 5, known: 2, count: 3, complete: false, approx: false });
  });
});

describe("bestOffer", () => {
  const offer = (price, size, extra) => ({ price, size, unit: "g", date: "2026-12-28", ...extra });
  const item = { id: "x", amounts: [{ qty: 800, unit: "g" }] };
  const shops = ["lidl", "colruyt", "delhaize"];

  it("compares what the needed packs cost, not one pack", () => {
    const prices = { x: { lidl: offer(1, 250), colruyt: offer(1.5, 1000) } };
    expect(bestOffer(item, prices, shops, "2026-12-29")).toMatchObject({ shop: "colruyt", packs: 1, cost: 1.5 });
  });

  it("is null when no price is known or the promo has ended", () => {
    expect(bestOffer(item, {}, shops, "2026-12-29")).toBeNull();
    expect(bestOffer(item, { x: { lidl: offer(1, 250, { promoUntil: "2026-12-28" }) } }, shops, "2026-12-29")).toBeNull();
  });
});

describe("offers with dates and cards", () => {
  const week = (price, promoFrom, promoUntil, extra) => ({ price, size: 500, unit: "g", date: "2026-12-29", promoFrom, promoUntil, ...extra });
  const lidl = [week(2, "2026-12-28", "2027-01-02", { card: { price: 1, until: "2027-01-02" } }), week(3, "2027-01-04", "2027-01-09")];
  const prices = { x: { lidl, colruyt: week(1.5, null, null) } };
  const item = { id: "x", amounts: [{ qty: 500, unit: "g" }] };

  it("picks the offer that holds today, both ends included", () => {
    for (const [day, price] of [["2026-12-28", 2], ["2027-01-02", 2], ["2027-01-04", 3], ["2027-01-09", 3]]) expect(activeOffer(lidl, day).price).toBe(price);
    for (const day of ["2026-12-27", "2027-01-03", "2027-01-10"]) expect(activeOffer(lidl, day)).toBeNull();
    expect(activeOffer([], "2027-01-04")).toBeNull();
    expect(activeOffer([week(4, null, null), week(2, "2026-12-28", "2027-01-02")], "2026-12-29").price).toBe(2);
  });

  it("knows the next offer", () => {
    expect(upcomingOffer(lidl, "2027-01-03").price).toBe(3);
    expect(upcomingOffer(lidl, "2027-01-04")).toBeNull();
    expect(upcomingOffer(undefined, "2027-01-04")).toBeNull();
  });

  it("never counts a card price in totals or in cheapest", () => {
    expect(bestOffer(item, prices, ["lidl", "colruyt"], "2026-12-29")).toMatchObject({ shop: "colruyt", cost: 1.5 });
    const { rows, cheapest } = basketTotals([item], prices, ["lidl", "colruyt"], "2026-12-29");
    expect([rows[0].total, cheapest]).toEqual([2, "colruyt"]);
    expect(cardPrice(lidl[0], "2027-01-02")).toEqual({ price: 1, until: "2027-01-02" });
    expect(cardPrice(lidl[0], "2027-01-03")).toBeNull();
    expect(cardPrice(lidl[1], "2027-01-04")).toBeNull();
  });

  it("calls a price old after 30 days", () => {
    expect(isOld({ date: "2026-12-01" }, "2026-12-31")).toBe(false);
    expect(isOld({ date: "2026-12-01" }, "2027-01-01")).toBe(true);
  });
});
