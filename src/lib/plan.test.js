import { describe, expect, it } from "vitest";
import ingredients from "../data/ingredients.json";
import { recipes } from "../data/sample/recipes.json";
import { buildPlan, mergeList, planNeeds, portionsForEntry, swapMeal, upcomingDays } from "./plan.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const recipesById = Object.fromEntries(recipes.map((r) => [r.id, r]));
const today = new Date(2026, 11, 29); // a Tuesday
const profile = { adults: 2, kids: 0, meals: ["lunch", "dinner", "mealprep"], days: ["tue", "wed", "thu"], moods: [], diets: [], dislikes: [], allergies: [], appliances: ["hob", "oven"] };
const plan = () => buildPlan({ recipes, byId, profile, fridge: {}, today });

describe("week plan", () => {
  it("starts today and keeps only chosen days", () => {
    expect(upcomingDays(["mon", "tue"], today)).toEqual([
      { day: "tue", date: "2026-12-29" },
      { day: "mon", date: "2027-01-04" },
    ]);
  });

  it("uses leftovers for the next lunch and doubles that dinner", () => {
    const p = plan();
    expect(p).toHaveLength(6);
    const lunch = p.findIndex((e, i) => e.leftover && i > 0);
    expect(p[lunch].slot).toBe("lunch");
    const source = p.findIndex((e) => e.slot === "dinner" && e.recipeId === p[lunch].recipeId);
    expect(portionsForEntry(p, source, profile)).toBe(4);
    expect(portionsForEntry(p, lunch, profile)).toBe(2);
  });

  it("never plans a recipe with the person's allergen", () => {
    const safe = buildPlan({ recipes, byId, profile: { ...profile, allergies: ["milk", "eggs"] }, fridge: {}, today });
    for (const e of safe) for (const l of recipesById[e.recipeId].ingredients) expect(byId[l.id].allergens.filter((a) => a === "milk" || a === "eggs")).toEqual([]);
  });

  it("moves leftovers along when a dinner is swapped", () => {
    const p = plan();
    const source = p.findIndex((e) => e.slot === "dinner");
    const old = p[source].recipeId;
    const next = swapMeal(p, source, "leek-soup");
    expect(next[source].recipeId).toBe("leek-soup");
    expect(next.filter((e) => e.leftover && e.recipeId === old)).toEqual([]);
    expect(next.some((e) => e.leftover && e.recipeId === "leek-soup")).toBe(true);
  });

  it("needs only what is not in the fridge", () => {
    const one = [{ recipeId: "omelette", slot: "dinner", leftover: false }];
    const needs = planNeeds(one, recipesById, { eggs: {}, onions: {} }, { adults: 4, kids: 0 });
    expect(needs.eggs).toBeUndefined();
    expect(needs.peppers).toEqual({ pc: 2 });
    expect(needs.butter).toEqual({ g: 20 });
  });

  it("does not double an ingredient added from a planned recipe", () => {
    const list = mergeList({ rice: { g: 300 } }, { "curry:rice": { id: "rice", qty: 150, unit: "g" }, "x:milk": { id: "milk", qty: 100, unit: "ml" } }, {}, {}, new Set(["curry"]));
    expect(list).toEqual([
      { id: "rice", amounts: [{ unit: "g", qty: 300 }] },
      { id: "milk", amounts: [{ unit: "ml", qty: 100 }] },
    ]);
  });

  it("adds an unplanned recipe on top of what the plan needs", () => {
    const list = mergeList({ rice: { g: 300 } }, { "other:rice": { id: "rice", qty: 150, unit: "g" } }, {}, {}, new Set(["curry"]));
    expect(list[0].amounts).toEqual([{ unit: "g", qty: 450 }]);
  });

  it("rounds countable things up on the list", () => {
    expect(mergeList({ courgette: { pc: 1.5 } }, {}, {}, {})[0].amounts).toEqual([{ unit: "pc", qty: 2 }]);
  });

  it("leaves out removed items and what is already in the fridge", () => {
    expect(mergeList({ rice: { g: 1 }, milk: { ml: 1 } }, {}, { rice: true }, { milk: {} })).toEqual([]);
  });
});
