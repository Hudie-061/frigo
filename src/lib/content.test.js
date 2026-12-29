// The data and the texts must stay complete.
import { describe, expect, it } from "vitest";
import ingredients from "../data/ingredients.json";
import priceData from "../data/prices.json";
import { recipes } from "../data/sample/recipes.json";
import en from "../i18n/en.js";
import fr from "../i18n/fr.js";
import { translate } from "../i18n/translate.js";
import { askFrench } from "./french.js";
import { ALLERGENS } from "./match.js";
import { listText } from "./listText.js";
import { cleanOffer } from "./prices.js";
import { matchesSearch } from "./search.js";
import { initialState, reducer } from "./state.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const keys = (node, path = "") => Object.entries(node).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${path}${k}.`) : [`${path}${k}`]));

describe("interface texts", () => {
  it("have identical keys in English and French", () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort());
  });

  it("use the same placeholders", () => {
    for (const key of keys(en)) {
      const get = (d) => key.split(".").reduce((n, p) => n[p], d);
      const marks = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort();
      expect([key, marks(get(fr))]).toEqual([key, marks(get(en))]);
    }
  });

  it("pick plural forms", () => {
    expect(translate("en", "fridge.count", { count: 1 })).toBe("1 thing");
    expect(translate("fr", "fridge.count", { count: 2 })).toBe("2 produits");
  });
});

describe("ingredient data", () => {
  it("has about sixty or more unique, complete entries", () => {
    expect(ingredients.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ingredients.map((i) => i.id)).size).toBe(ingredients.length);
    for (const i of ingredients) {
      for (const field of ["en", "fr", "nl", "emoji", "unit", "category", "aisle", "source"]) expect(i[field], `${i.id}.${field}`).toBeTruthy();
      expect(["le", "la", "l'", "les"]).toContain(i.frArticle);
      expect(typeof i.usuallyAtLidl).toBe("boolean");
      for (const a of i.allergens) expect(ALLERGENS).toContain(a);
    }
  });

  it("covers every recipe ingredient and price", () => {
    for (const r of recipes) {
      for (const l of r.ingredients) expect(byId[l.id], `${r.id}: ${l.id}`).toBeDefined();
      expect(r.steps.fr).toHaveLength(r.steps.en.length);
    }
    for (const id of Object.keys(priceData.prices)) expect(byId[id], id).toBeDefined();
  });

  it("ships only real prices, each with a size and the day it was seen", () => {
    expect(priceData.sample).toBe(false);
    for (const [id, shops] of Object.entries(priceData.prices)) {
      for (const offer of Object.values(shops).flat()) expect(cleanOffer(offer), id).not.toBeNull();
    }
  });
});

describe("asking in the shop", () => {
  it("writes correct French sentences", () => {
    expect(askFrench(byId["creme-fraiche"])).toBe("Bonjour, où se trouve la crème fraîche, s’il vous plaît\u202f?");
    expect(askFrench(byId.eggs)).toBe("Bonjour, où se trouvent les œufs, s’il vous plaît\u202f?");
    expect(askFrench(byId["olive-oil"])).toBe("Bonjour, où se trouve l’huile d’olive, s’il vous plaît\u202f?");
  });

  it("keeps the French shelf name in a copied English list", () => {
    const t = (key, vars) => translate("en", key, vars);
    const text = listText({ items: [{ id: "eggs", amounts: [{ unit: "pc", qty: 4 }] }], byId, ticked: {}, aisles: ["dairy"], lang: "en", nameOf: (i) => i.en, t });
    expect(text).toContain("☐ Eggs (Œufs) — 4");
  });

  it("finds food without accents", () => {
    expect(matchesSearch(byId.eggs, "oeuf")).toBe(true);
    expect(matchesSearch(byId["creme-fraiche"], "creme fr")).toBe(true);
  });
});

describe("state", () => {
  it("moves bought items into the fridge and off the added list", () => {
    let s = initialState();
    s = reducer(s, { type: "list/add", source: "r", lines: [{ id: "milk", qty: 100, unit: "ml" }] });
    s = reducer(s, { type: "list/tick", id: "milk" });
    s = reducer(s, { type: "list/bought", ids: ["milk"] });
    expect(s.fridge).toEqual({ milk: {} });
    expect(s.extras).toEqual({});
    expect(s.ticked).toEqual({});
  });

  it("reset keeps only the language", () => {
    const s = reducer({ ...initialState("fr"), session: { name: "A" }, fridge: { milk: {} } }, { type: "reset" });
    expect(s).toEqual(initialState("fr"));
  });
});
