import { describe, expect, it } from "vitest";
import ingredients from "../data/ingredients.json";
import { foodsIn, recipeProblems } from "./recipeCheck.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const good = () => ({
  id: "x", title: { en: "Butter pasta", fr: "Pâtes au beurre" }, minutes: 15, servings: 2, meals: ["dinner"], moods: ["quick"], appliances: ["hob"],
  art: { emoji: "🍝", tone: "sun" }, photo: null,
  ingredients: [{ id: "pasta", qty: 200, unit: "g" }, { id: "butter", qty: 30, unit: "g" }],
  steps: { en: ["Boil the pasta.", "Stir in the butter."], fr: ["Faites cuire les pâtes.", "Ajoutez le beurre."] },
});
const broken = (change) => {
  const recipe = good();
  change(recipe);
  return recipeProblems(recipe, byId);
};

describe("recipeProblems", () => {
  it("accepts an honest recipe", () => expect(recipeProblems(good(), byId)).toEqual([]));

  it("catches a food in the steps that is not on the list, in either language", () => {
    expect(broken((r) => (r.steps.en[1] = "Stir in the butter and some parmesan."))).toEqual(["not on the ingredient list (en): parmesan"]);
    expect(broken((r) => (r.steps.fr[1] = "Ajoutez le beurre et des noisettes."))).toEqual(["not on the ingredient list (fr): noisettes"]);
    expect(broken((r) => (r.title.en = "Walnut pasta with walnuts"))[0]).toContain("walnut");
  });

  it("catches unknown products, wrong units and silly amounts", () => {
    expect(broken((r) => (r.ingredients[0].id = "truffle"))).toEqual(["unknown ingredient: truffle"]);
    expect(broken((r) => (r.ingredients[0].id = "constructor"))).toEqual(["unknown ingredient: constructor"]);
    expect(broken((r) => (r.ingredients[0].unit = "pc"))[0]).toContain("unit of pasta");
    for (const qty of [0, -1, 5000, "200", null, NaN]) expect(broken((r) => (r.ingredients[0].qty = qty)), String(qty)).toEqual(["amount of pasta"]);
    expect(broken((r) => r.ingredients.push({ id: "butter", qty: 1, unit: "g" }))).toContain("ingredient twice");
  });

  it("catches missing texts and never throws on rubbish", () => {
    expect(broken((r) => r.steps.fr.pop())).toEqual(["steps"]);
    expect(broken((r) => delete r.title.fr)).toEqual(["title"]);
    for (const rubbish of [null, 1, "x", [], {}, { ingredients: [null], steps: 3, title: 4 }]) expect(recipeProblems(rubbish, byId).length).toBeGreaterThan(0);
  });
});

describe("foodsIn", () => {
  const ids = (text, lang) => foodsIn(text, lang).map((f) => f.ids);
  it("does not take a spoon or a lunchbox for food", () => {
    expect(ids("Une cuillère à café de sel", "fr")).toEqual([["salt"]]);
    expect(ids("Parfait dans la boîte à tartines", "fr")).toEqual([]);
  });

  it("tells mincing garlic from the mince", () => {
    expect(foodsIn("Dice the onion and mince the garlic.", "en").map((f) => f.word)).toEqual(["garlic", "onion"]);
    expect(foodsIn("Mince the garlic.", "en").map((f) => f.word)).toEqual(["garlic"]);
    expect(foodsIn("Brown the mince with the garlic.", "en").map((f) => f.word).sort()).toEqual(["garlic", "mince"]);
  });

  it("reads the longest name", () => {
    expect(ids("Add the coconut milk", "en")).toEqual([["coconut-milk"]]);
    expect(ids("Ajoutez les pommes de terre", "fr")).toEqual([["potatoes"]]);
    expect(ids("Battez les œufs avec l’huile d’olive", "fr")).toEqual(expect.arrayContaining([["eggs"], ["olive-oil"]]));
  });
});
