// The product catalogue and its real prices (contract: catalog/README.md).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readHits, parseSize, parseUnitPrice, unitPriceAgrees } from "../../catalog/lib.mjs";
import leaflets from "../../catalog/lidl/offers.json";
import targetData from "../../catalog/targets.json";
import { ALLERGENS } from "../lib/match.js";
import en from "../i18n/en.js";
import ingredients from "./ingredients.json";
import priceData from "./prices.json";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHOPS = ["lidl", "colruyt", "delhaize"];
const UNITS = ["g", "ml", "pc"];
const FETCHED = ["colruyt", "delhaize"];

const NEW_IDS = `shallots spring-onions ginger parsley basil celery cauliflower brussels-sprouts green-beans red-cabbage
  pumpkin sweet-potatoes fennel cherry-tomatoes oranges limes pears grapes strawberries blueberries chicken-thighs
  minced-mix pork-chops beef-steak turkey-breast smoked-salmon chorizo gouda goat-cheese ricotta mascarpone puff-pastry
  couscous bulgur quinoa white-beans rice-noodles breadcrumbs sugar baking-powder sunflower-oil vinegar ketchup
  black-pepper salt cumin oregano almonds dark-chocolate frozen-peas`.split(/\s+/);

const offers = Object.entries(priceData.prices).flatMap(([id, shops]) =>
  Object.entries(shops).flatMap(([shop, o]) => [o].flat().map((offer) => ({ id, shop, offer }))),
);

describe("catalogue ingredients", () => {
  it("are 120, unique, with the 50 new ids", () => {
    expect(ingredients).toHaveLength(120);
    expect(new Set(ingredients.map((i) => i.id)).size).toBe(120);
    expect(NEW_IDS).toHaveLength(50);
    for (const id of NEW_IDS) expect(byId[id], id).toBeDefined();
  });

  it("have every field with a known value", () => {
    for (const i of ingredients) {
      for (const f of ["en", "fr", "nl", "emoji"]) expect(i[f], `${i.id}.${f}`).toBeTruthy();
      expect(["le", "la", "l'", "les"], i.id).toContain(i.frArticle);
      expect(["fresh", "meat", "fridge", "pantry"], i.id).toContain(i.category);
      expect(Object.keys(en.aisle), i.id).toContain(i.aisle);
      expect(["g", "ml", "pc", "clove", "slice", "tbsp", "tsp"], i.id).toContain(i.unit);
      expect(["plant", "dairy", "egg", "honey", "meat", "pork", "fish", "shellfish"], i.id).toContain(i.source);
      for (const a of i.allergens) expect(ALLERGENS, i.id).toContain(a);
      for (const g of i.groups) expect(Object.keys(en.group), i.id).toContain(g);
      expect(typeof i.usuallyAtLidl, i.id).toBe("boolean");
    }
  });

  // What the chosen shop products declare as "contient" (Colruyt product pages, 2026-12-29).
  it.each([
    ["grated-cheese", ["milk", "eggs"]],
    ["sausages", ["eggs"]],
    ["minced-mix", ["eggs"]],
    ["ham", ["celery", "milk"]],
    ["mussels", ["molluscs", "gluten"]],
    ["curry-powder", ["mustard", "sulphites"]],
    ["white-beans", ["sulphites"]],
  ])("%s keeps the allergens its shop product declares", (id, allergens) => {
    expect(byId[id].allergens).toEqual(expect.arrayContaining(allergens));
  });

  it("tag animal products so diets and dislikes catch them", () => {
    for (const i of ingredients) {
      if (i.source === "fish") expect(i.allergens, i.id).toContain("fish");
      if (i.source === "dairy") expect(i.allergens, i.id).toContain("milk");
      if (i.source === "egg") expect(i.allergens, i.id).toContain("eggs");
      if (i.source === "pork") expect(i.groups, i.id).toContain("pork");
      if (i.groups.includes("pork")) expect(i.source, i.id).toBe("pork");
    }
    expect(byId["minced-mix"].groups).toEqual(["pork", "beef"]);
  });
});

describe("real prices", () => {
  it("are marked real and belong to known ingredients and shops", () => {
    expect(priceData.sample).toBe(false);
    expect(priceData.seedDate).toMatch(DATE);
    for (const { id, shop } of offers) {
      expect(byId[id], id).toBeDefined();
      expect(SHOPS, id).toContain(shop);
    }
  });

  it("follow the offer contract", () => {
    const date = (d) => d === null || DATE.test(d);
    const link = (u) => u === null || u.startsWith("https://");
    for (const { id, shop, offer: o } of offers) {
      const at = `${id} ${shop}`;
      expect(o.price, at).toBeGreaterThan(0);
      expect(Math.abs(o.price * 100 - Math.round(o.price * 100)), at).toBeLessThan(1e-6);
      expect(o.size, at).toBeGreaterThan(0);
      expect(UNITS, at).toContain(o.unit);
      expect(o.date, at).toMatch(DATE);
      expect(o.name, at).toBeTruthy();
      expect(link(o.url) && link(o.image), at).toBe(true);
      expect(date(o.promoFrom) && date(o.promoUntil), at).toBe(true);
      if (o.card !== null) {
        expect(o.card.price, at).toBeGreaterThan(0);
        expect(o.card.price, at).toBeLessThan(o.price);
        expect(date(o.card.until), at).toBe(true);
      }
    }
  });
});

describe("Lidl offers", () => {
  it("hold the cheapest leaflet row per ingredient and dates", () => {
    const perUnit = (o) => o.price / o.size;
    for (const i of ingredients) {
      const rows = leaflets.filter((r) => r.id === i.id);
      const kept = priceData.prices[i.id]?.lidl ?? [];
      expect(Array.isArray(kept), i.id).toBe(true);
      const periods = new Set(rows.map((r) => [r.leaflet, r.offer.promoFrom, r.offer.promoUntil].join("|")));
      expect(kept, i.id).toHaveLength(periods.size);
      for (const r of rows) {
        const same = kept.filter((o) => o.promoFrom === r.offer.promoFrom && o.promoUntil === r.offer.promoUntil);
        expect(Math.min(...same.map(perUnit)), i.id).toBeLessThanOrEqual(perUnit(r.offer));
      }
      for (const o of kept) expect(rows.map((r) => r.offer), i.id).toContainEqual(o);
    }
  });
});

describe("refresh targets", () => {
  const { targets } = targetData;

  it("cover every ingredient, with the Lidl flag and a Brussels Colruyt", () => {
    expect(targetData.colruytPlaceId).toBe(471);
    expect(Object.keys(targets).sort()).toEqual(ingredients.map((i) => i.id).sort());
    for (const i of ingredients) expect(targets[i.id].lidl, i.id).toBe(i.usuallyAtLidl);
  });

  it("match the priced products one to one", () => {
    for (const shop of FETCHED) {
      for (const i of ingredients) {
        const target = targets[i.id][shop];
        const offer = priceData.prices[i.id]?.[shop];
        const at = `${i.id} ${shop}`;
        expect(Boolean(target), at).toBe(Boolean(offer));
        if (!target) continue;
        expect(target.q, at).toBeTruthy();
        expect(Number.isInteger(target.n) && target.n >= 1, at).toBe(true);
        expect([target.size, target.unit], at).toEqual([offer.size, offer.unit]);
        expect(offer.url.endsWith(`/${target.pid}`), at).toBe(true);
      }
    }
  });
});

describe("reading shop data", () => {
  it("reads pack sizes", () => {
    expect(parseSize("6 x 1 l")).toEqual({ size: 6000, unit: "ml" });
    expect(parseSize("2,5kg")).toEqual({ size: 2500, unit: "g" });
    expect(parseSize("+/- 150 gr")).toEqual({ size: 150, unit: "g" });
    expect(parseSize("12pc")).toEqual({ size: 12, unit: "pc" });
    expect(parseSize("a bunch")).toBeNull();
  });

  it("checks a size against the shop's unit price within 3%", () => {
    expect(unitPriceAgrees(3.09, 250, "g", parseUnitPrice(12.36, "kg"))).toBe(true);
    expect(unitPriceAgrees(3.09, 200, "g", parseUnitPrice(12.36, "kg"))).toBe(false);
    expect(unitPriceAgrees(2.3, 12, "pc", parseUnitPrice("0.19/s"))).toBe(true);
    expect(unitPriceAgrees(2.3, 12, "pc", parseUnitPrice("4.00/kg"))).toBeNull();
  });
});

// The raw results are not in git: these run on the machine that collected them.
describe.skipIf(!existsSync(new URL("../../catalog/data", import.meta.url)))("against the saved shop results", () => {
  const hits = existsSync(new URL("../../catalog/data", import.meta.url)) ? readHits() : [];
  const chosen = offers.filter((o) => FETCHED.includes(o.shop));
  const source = ({ shop, offer }) => hits.filter((h) => h.shop === shop && h.url === offer.url);

  it("took every price from the shop, with a size that agrees with its unit price", () => {
    for (const c of chosen) {
      const at = `${c.id} ${c.shop}`;
      const hit = source(c).find((h) => h.price === c.offer.price && h.date === c.offer.date);
      expect(hit, at).toBeDefined();
      expect(unitPriceAgrees(c.offer.price, c.offer.size, c.offer.unit, hit.unitPrice), at).not.toBe(false);
    }
  });

  it("only uses queries that returned the product", () => {
    for (const c of chosen) {
      const { q, pid, n } = targetData.targets[c.id][c.shop];
      expect(source(c).some((h) => h.q === q && h.pid === pid && h.rank === n), `${c.id} ${c.shop}`).toBe(true);
    }
  });
});
