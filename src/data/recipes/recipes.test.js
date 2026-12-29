// Every recipe that ships with the app must be honest, tidy and useful to people with rules.
import { describe, expect, it } from "vitest";
import ingredients from "../ingredients.json";
import { ALLERGENS, allowedRecipes, DIETS } from "../../lib/match.js";
import { recipeProblems, unusedIngredients } from "../../lib/recipeCheck.js";
import { recipes } from "./index.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const fits = (profile) => allowedRecipes(recipes, { allergies: [], diets: [], dislikes: [], appliances: [], ...profile }, byId);

describe("recipe library", () => {
  it.each(recipes.map((r) => [r.id, r]))("%s passes every check", (_id, recipe) => {
    expect(recipeProblems(recipe, byId)).toEqual([]);
    expect(unusedIngredients(recipe)).toEqual([]);
    expect(recipe.id).toMatch(/^[a-z0-9-]{3,60}$/);
    expect(recipe.id.startsWith("ai-")).toBe(false);
    expect(recipe.photo).toBeNull();
  });

  it("has no doubles", () => {
    for (const of of [(r) => r.id, (r) => r.title.en.toLowerCase(), (r) => r.title.fr.toLowerCase()]) {
      expect(new Set(recipes.map(of)).size).toBe(recipes.length);
    }
  });

  it("has enough for everyone", () => {
    expect(recipes.length).toBeGreaterThanOrEqual(60);
    for (const diet of Object.keys(DIETS)) expect(fits({ diets: [diet] }).length, diet).toBeGreaterThanOrEqual(12);
    for (const allergen of ALLERGENS) expect(fits({ allergies: [allergen] }).length, allergen).toBeGreaterThanOrEqual(20);
    expect(fits({ allergies: ["gluten", "milk"] }).length).toBeGreaterThanOrEqual(10);
    expect(fits({ appliances: ["hob"] }).length).toBeGreaterThanOrEqual(20);
    for (const meal of ["lunch", "dinner", "lunchbox"]) expect(recipes.filter((r) => r.meals.includes(meal)).length, meal).toBeGreaterThanOrEqual(12);
  });
});
