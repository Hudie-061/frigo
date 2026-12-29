import { describe, expect, it } from "vitest";
import ingredients from "../data/ingredients.json";
import { recipes } from "../data/recipes/index.js";
import { ALLERGENS, allowedRecipes, dietTags, DIETS, groupMatches, isAllowed, matchRecipe, portionsFor, recipeBlockers, scaleQty, swapRule } from "./match.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const nobody = { allergies: [], diets: [], dislikes: [], appliances: [] };
const person = (patch) => ({ ...nobody, ...patch });
const recipe = (...ids) => ({ id: "r", minutes: 10, appliances: ["hob"], ingredients: ids.map((id) => ({ id, qty: 2, unit: "pc" })) });

describe("allergens come from ingredient data", () => {
  it.each(ALLERGENS)("never lets %s through", (allergen) => {
    for (const r of allowedRecipes(recipes, person({ allergies: [allergen] }), byId)) {
      for (const line of r.ingredients) expect(byId[line.id].allergens).not.toContain(allergen);
    }
  });

  it("ignores any flag written on the recipe", () => {
    const liar = { ...recipe("milk"), allergenFree: true, allergens: [], safe: true };
    expect(isAllowed(liar, person({ allergies: ["milk"] }), byId)).toBe(false);
  });

  it("changes when the ingredient data changes", () => {
    const r = recipe("rice");
    const tainted = { rice: { ...byId.rice, allergens: ["sesame"] } };
    expect(isAllowed(r, person({ allergies: ["sesame"] }), byId)).toBe(true);
    expect(isAllowed(r, person({ allergies: ["sesame"] }), tainted)).toBe(false);
  });

  it("fails closed on an unknown ingredient when the person has any rule", () => {
    const r = recipe("mystery-sauce");
    expect(isAllowed(r, person({ allergies: ["fish"] }), byId)).toBe(false);
    expect(isAllowed(r, person({ diets: ["vegan"] }), byId)).toBe(false);
    expect(isAllowed(r, nobody, byId)).toBe(true);
    expect(recipeBlockers(r, nobody, byId).unknown).toEqual(["mystery-sauce"]);
  });
});

describe("diet and dislikes", () => {
  it.each(Object.keys(DIETS))("excludes everything forbidden by %s", (diet) => {
    const left = allowedRecipes(recipes, person({ diets: [diet] }), byId);
    expect(left.length).toBeGreaterThan(0);
    for (const r of left) for (const line of r.ingredients) expect(DIETS[diet](byId[line.id])).toBe(false);
  });

  it("applies diets to the right foods", () => {
    expect(isAllowed(recipe("salmon"), person({ diets: ["vegetarian"] }), byId)).toBe(false);
    expect(isAllowed(recipe("salmon"), person({ diets: ["pescatarian"] }), byId)).toBe(true);
    expect(isAllowed(recipe("bacon"), person({ diets: ["pescatarian"] }), byId)).toBe(false);
    expect(isAllowed(recipe("eggs"), person({ diets: ["vegan"] }), byId)).toBe(false);
    expect(isAllowed(recipe("minced-beef"), person({ diets: ["no-pork"] }), byId)).toBe(true);
  });

  it("excludes disliked ingredients and groups", () => {
    expect(isAllowed(recipe("aubergine"), person({ dislikes: ["aubergine"] }), byId)).toBe(false);
    expect(isAllowed(recipe("prawns"), person({ dislikes: ["group:seafood"] }), byId)).toBe(false);
    expect(isAllowed(recipe("ham"), person({ dislikes: ["group:pork"] }), byId)).toBe(false);
    expect(isAllowed(recipe("rice"), person({ dislikes: ["group:pork"] }), byId)).toBe(true);
  });

  it("hides recipes that need an appliance the person lacks, unless unanswered", () => {
    const oven = { ...recipe("rice"), appliances: ["oven"] };
    expect(allowedRecipes([oven], person({ appliances: ["hob"] }), byId)).toEqual([]);
    expect(allowedRecipes([oven], person({ appliances: [] }), byId)).toEqual([oven]);
  });
});

describe("matching, grouping and portions", () => {
  it("splits have and missing", () => {
    const m = matchRecipe(recipe("eggs", "milk", "rice"), { eggs: { soon: true } });
    expect(m.have.map((l) => l.id)).toEqual(["eggs"]);
    expect(m.missing.map((l) => l.id)).toEqual(["milk", "rice"]);
    expect([m.haveCount, m.total, m.soonCount]).toEqual([1, 3, 1]);
  });

  it("groups by number missing", () => {
    const fridge = { eggs: {} };
    const groups = groupMatches([recipe("eggs"), recipe("eggs", "milk", "rice"), recipe("milk", "rice", "pasta")].map((r) => matchRecipe(r, fridge)));
    expect([groups.ready.length, groups.few.length, groups.shop.length]).toEqual([1, 1, 1]);
  });

  it("rescales amounts to something measurable", () => {
    expect(scaleQty(200, "g", 2, 3)).toBe(300);
    expect(scaleQty(2, "pc", 2, 1)).toBe(1);
    expect(scaleQty(1, "clove", 2, 5)).toBe(2.5);
    expect(scaleQty(1, "tbsp", 4, 1)).toBe(0.5);
    expect(scaleQty(10, "g", 2, 1)).toBe(5);
    expect(scaleQty(123, "g", 2, 2)).toBe(123);
  });

  it("counts kids as smaller portions", () => {
    expect(portionsFor({ adults: 2, kids: 2 })).toBe(3);
    expect(portionsFor({ adults: 1, kids: 0 })).toBe(1);
  });

  it("derives diet labels from ingredients", () => {
    expect(dietTags(recipe("rice", "onions"), byId)).toEqual(["vegan", "gluten-free"]);
    expect(dietTags(recipe("pasta", "eggs"), byId)).toEqual(["vegetarian"]);
    expect(dietTags(recipe("minced-beef"), byId)).toEqual(["gluten-free"]);
  });
});

describe("food that does the same job", () => {
  const recipe = { ingredients: [{ id: "pasta", qty: 200, unit: "g" }, { id: "minced-beef", qty: 300, unit: "g" }] };
  const none = { allergies: [], diets: [], dislikes: [] };

  it("is used only when asked for, and says so", () => {
    expect(matchRecipe(recipe, { spaghetti: { soon: true } }).missing).toHaveLength(2);
    const match = matchRecipe(recipe, { spaghetti: { soon: true } }, swapRule(none, byId));
    expect(match.have).toEqual([{ id: "pasta", qty: 200, unit: "g", instead: "spaghetti" }]);
    expect(match.missing.map((l) => l.id)).toEqual(["minced-beef"]);
    expect(match.soonCount).toBe(1);
  });

  it("never brings in what the person's rules forbid", () => {
    const fridge = { "minced-mix": {} };
    expect(matchRecipe(recipe, fridge, swapRule(none, byId)).have.map((l) => l.instead)).toEqual(["minced-mix"]);
    for (const rules of [{ diets: ["no-pork"] }, { allergies: ["eggs"] }, { dislikes: ["group:pork"] }]) {
      expect(matchRecipe(recipe, fridge, swapRule({ ...none, ...rules }, byId)).have, JSON.stringify(rules)).toEqual([]);
    }
  });

  it("prefers the real thing", () => {
    expect(matchRecipe(recipe, { pasta: {}, spaghetti: {} }, swapRule(none, byId)).have).toEqual([recipe.ingredients[0]]);
  });
});
