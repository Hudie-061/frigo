import { describe, expect, it } from "vitest";
import { initialState, reducer, restoreState } from "./state.js";

describe("pantry basics", () => {
  it("adds what is missing without touching what is there", () => {
    const state = { ...initialState(), fridge: { salt: { soon: true } } };
    expect(reducer(state, { type: "fridge/add", ids: ["salt", "flour"] }).fridge).toEqual({ salt: { soon: true }, flour: {} });
  });

  it("remembers the answer, fills it into old saves and forgets it on reset", () => {
    const asked = reducer(initialState(), { type: "basics/asked" });
    expect(asked.basicsAsked).toBe(true);
    const { basicsAsked, ...old } = initialState();
    expect(restoreState(old, "en").basicsAsked).toBe(false);
    expect(restoreState(asked, "en").basicsAsked).toBe(true);
    expect(reducer(asked, { type: "reset" }).basicsAsked).toBe(false);
  });
});

describe("deleting an idea", () => {
  it("takes it off the week and the list, but keeps what is already bought", () => {
    const state = {
      ...initialState(),
      plan: [
        { slot: "dinner", recipeId: "ai-soup" },
        { slot: "dinner", recipeId: "leek-soup" },
        { slot: "lunch", recipeId: "ai-soup", leftover: true },
      ],
      extras: {
        "ai-soup:rice": { id: "rice", qty: 1, unit: "g" },
        "ai-soup:milk": { id: "milk", qty: 1, unit: "ml" },
        "leek-soup:leeks": { id: "leeks", qty: 1, unit: "pc" },
      },
      ticked: { milk: true },
    };
    const next = reducer(state, { type: "recipe/forget", id: "ai-soup" });
    expect(next.plan.map((e) => e.recipeId)).toEqual(["leek-soup"]);
    expect(Object.keys(next.extras)).toEqual(["ai-soup:milk", "leek-soup:leeks"]);
  });
});
