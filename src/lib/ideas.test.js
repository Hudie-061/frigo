import { beforeEach, describe, expect, it, vi } from "vitest";
import ingredients from "../data/ingredients.json";
import { recipes as library } from "../data/recipes/index.js";
import {
  buildRequest, forgetIdeas, fridgeProducts, IDEAS_KEY, ideaRequests, loadIdeas, MAX_IDEAS, mergeIdeas, NO_REQUEST, readIdeas, saveIdeas, slug, usedIds,
} from "./ideas.js";
import { ALLERGENS } from "./match.js";
import { recipeProblems } from "./recipeCheck.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
// No ingredient in the catalogue has lupin yet: the filter must hold for one that would.
const withLupin = { ...byId, "lupin-flour": { id: "lupin-flour", unit: "g", allergens: ["lupin"], source: "plant", groups: [], aisle: "grocery" } };

const nobody = { adults: 2, kids: 0, meals: ["dinner"], moods: [], diets: [], dislikes: [], allergies: [], appliances: ["hob", "oven"] };
const person = (rules) => ({ ...nobody, ...rules });
const everything = (catalogue) => Object.fromEntries(Object.keys(catalogue).map((id) => [id, {}]));

const row = (patch = {}) => ({
  title: { en: "Buttery carrot rice", fr: "Riz aux carottes au beurre" },
  minutes: 25,
  servings: 2,
  meals: ["dinner"],
  moods: ["quick"],
  appliances: ["hob"],
  emoji: "🥕",
  ingredients: [
    { id: "rice", qty: 150, unit: "g" },
    { id: "carrots", qty: 2, unit: "pc" },
    { id: "butter", qty: 20, unit: "g" },
  ],
  steps: {
    en: ["Cook the rice in water.", "Soften the carrots in the butter, then stir in the rice."],
    fr: ["Faites cuire le riz dans de l’eau.", "Faites revenir les carottes dans le beurre, puis ajoutez le riz."],
  },
  ...patch,
});
const titled = (n, patch) => row({ title: { en: `Carrot rice ${n}`, fr: `Riz aux carottes ${n}` }, ...patch });
const context = (patch) => ({ profile: nobody, byId, recipes: library, ...patch });
const read = (rows, patch) => readIdeas({ recipes: rows }, context(patch), "2026-12-29");
const badAnswer = (run) => expect(run).toThrow(expect.objectContaining({ code: "ai_bad_answer" }));
const idea = (id) => ({ ...read([row()])[0], id });

describe("what is asked", () => {
  const request = (profile, catalogue = byId, fridge = everything(catalogue)) => buildRequest({ profile, fridge, byId: catalogue, recipes: library });

  it.each(ALLERGENS)("offers nothing with %s to someone allergic to it", (allergen) => {
    expect(Object.values(withLupin).some((i) => i.allergens.includes(allergen))).toBe(true);
    const fridge = Object.fromEntries(Object.keys(withLupin).map((id) => [id, { soon: true }]));
    const sent = request(person({ allergies: [allergen] }), withLupin, fridge);
    const ids = [...Object.keys(sent.products), ...sent.fridge, ...sent.soon];
    expect(Object.keys(sent.products).length).toBeGreaterThan(5);
    expect(ids.filter((id) => withLupin[id].allergens.includes(allergen))).toEqual([]);
  });

  it("follows diets and dislikes too", () => {
    const sent = request(person({ diets: ["vegan"], dislikes: ["carrots", "group:mushrooms"] }));
    for (const id of Object.keys(sent.products)) expect(byId[id].source, id).toBe("plant");
    expect(sent.products).not.toHaveProperty("carrots");
    expect(sent.products).not.toHaveProperty("mushrooms");
    expect(sent.fridge).not.toContain("eggs");
  });

  it("sends ids, units and tastes, never the rules, the name or a price", () => {
    const profile = person({ allergies: ["peanuts"], diets: ["no-pork"], dislikes: ["olives"], name: "Zoe", budget: 60, kids: 2, moods: ["asian"] });
    const sent = request(profile, byId, { rice: {}, eggs: { soon: true }, "not-a-food": {}, "peanut-butter": { soon: true } });
    expect(Object.keys(sent).sort()).toEqual(["appliances", "fridge", "have", "meals", "moods", "portions", "products", "soon"]);
    expect(sent).toMatchObject({ fridge: ["rice", "eggs"], soon: ["eggs"], appliances: ["hob", "oven"], meals: ["dinner"], moods: ["asian"], portions: 3 });
    expect(sent.products.rice).toBe("g");
    expect(JSON.stringify(sent)).not.toMatch(/Zoe|allerg|diet|dislike|budget|price|peanut-butter"/);
  });

  it("names at most 120 known recipes in their order, and caps the portions", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: `r${i}` }));
    const sent = buildRequest({ profile: person({ adults: 20 }), fridge: {}, byId, recipes: many });
    expect(sent.have).toHaveLength(120);
    expect(sent.have[0]).toBe("r0");
    expect(sent.portions).toBe(12);
  });

  it("counts only fridge things the person may eat", () => {
    expect(fridgeProducts({ rice: {}, eggs: {}, gone: {} }, person({ allergies: ["eggs"] }), byId)).toEqual(["rice"]);
  });
});

describe("what is accepted", () => {
  it("builds a full recipe", () => {
    const [recipe] = read([row({ extra: "ignored" })]);
    expect(recipe).toMatchObject({ id: "ai-buttery-carrot-rice", art: { emoji: "🥕", tone: "amber" }, photo: null, ai: true, madeOn: "2026-12-29" });
    expect(recipe).not.toHaveProperty("extra");
    expect(recipeProblems(recipe, byId)).toEqual([]);
  });

  it("drops a recipe that names a food off its list", () => {
    const sneaky = titled(1, { steps: { en: ["Cook the rice.", "Add the carrots, butter and peanuts."], fr: ["Cuisez le riz.", "Ajoutez les carottes et le beurre."] } });
    const french = titled(2, { steps: { en: ["Cook the rice.", "Add the carrots and butter."], fr: ["Cuisez le riz.", "Ajoutez les carottes, le beurre et du parmesan."] } });
    expect(read([sneaky, french, titled(3)]).map((r) => r.title.en)).toEqual(["Carrot rice 3"]);
    badAnswer(() => read([sneaky, french]));
  });

  it("drops a recipe with something this person may not eat, or an appliance they lack", () => {
    for (const rules of [{ allergies: ["milk"] }, { diets: ["vegan"] }, { dislikes: ["carrots"] }, { appliances: ["microwave"] }]) {
      badAnswer(() => read([row()], { profile: person(rules) }));
    }
    expect(read([row()], { profile: person({ appliances: [] }) })).toHaveLength(1);
  });

  it("drops unknown products, wrong units and rubbish", () => {
    const bad = [
      null,
      "soup",
      {},
      titled(1, { ingredients: "rice" }),
      titled(2, { ingredients: [null, { id: "rice", qty: 100, unit: "g" }] }),
      titled(3, { ingredients: [{ id: "unicorn", qty: 1, unit: "pc" }, { id: "rice", qty: 100, unit: "g" }] }),
      titled(4, { ingredients: [{ id: "rice", qty: 1, unit: "pc" }, { id: "butter", qty: 10, unit: "g" }] }),
      titled(5, { steps: { en: ["One."], fr: ["Un."] } }),
      titled(6, { minutes: "25" }),
      row({ title: { en: 5, fr: null } }),
    ];
    badAnswer(() => read(bad));
    expect(read([...bad, row()])).toHaveLength(1);
    badAnswer(() => readIdeas(null, context()));
    badAnswer(() => readIdeas({ recipes: {} }, context()));
  });

  it("drops a title that exists already, whatever its capitals", () => {
    const [first] = library;
    const again = row({ title: { en: first.title.en.toUpperCase(), fr: "Autre chose" } });
    const french = row({ title: { en: "Something else", fr: ` ${first.title.fr.toLowerCase()} ` } });
    badAnswer(() => read([again, french]));
    expect(read([row(), row({ title: { en: "BUTTERY CARROT RICE", fr: "Encore" } })])).toHaveLength(1);
  });

  it("keeps a test title as it is", () => {
    expect(read([row({ title: { en: "Test: carrot rice", fr: "Test: riz aux carottes" } })])[0].title.en).toBe("Test: carrot rice");
  });

  it("gives every recipe a free, plain id", () => {
    expect(slug("Œuf & Crème brûlée, Shepherd’s way!")).toBe("oeuf-creme-brulee-shepherds-way");
    expect(slug("x".repeat(39) + " yz")).toBe("x".repeat(39));
    expect(slug("***")).toBe("dish");
    const long = slug("A very long title about a very long dish that never ends at all");
    expect(long.length).toBeLessThanOrEqual(40);
    const twins = [row(), row({ title: { en: "Buttery carrot rice!", fr: "Autre" } })];
    expect(read(twins, { taken: ["ai-buttery-carrot-rice"] }).map((r) => r.id)).toEqual(["ai-buttery-carrot-rice-2", "ai-buttery-carrot-rice-3"]);
  });

  it("shows only a picture as the emoji", () => {
    const emojis = ["Yum", "🥕 carrot", "", null, "🍲".repeat(20), "👩‍🍳"].map((emoji, n) => titled(n, { emoji }));
    expect(read(emojis).map((r) => r.art.emoji)).toEqual(["🍽️", "🍽️", "🍽️", "🍽️", "🍽️", "👩‍🍳"]);
  });
});

describe("what stays on the device", () => {
  const list = (from, count) => Array.from({ length: count }, (_, i) => idea(`ai-${from}-${i}`));

  it("is newest first and at most 40", () => {
    const merged = mergeIdeas(list("old", MAX_IDEAS), list("new", 3), new Set());
    expect(merged).toHaveLength(MAX_IDEAS);
    expect(merged.slice(0, 4).map((r) => r.id)).toEqual(["ai-new-0", "ai-new-1", "ai-new-2", "ai-old-0"]);
    expect(merged.at(-1).id).toBe("ai-old-36");
  });

  it("never drops one that is planned or on the shopping list", () => {
    const used = usedIds({ plan: [{ recipeId: "ai-old-39" }], extras: { "ai-old-38:rice": { id: "rice" } } });
    const merged = mergeIdeas(list("old", MAX_IDEAS), list("new", 4), used);
    expect(merged).toHaveLength(MAX_IDEAS);
    expect(merged.map((r) => r.id)).toEqual(expect.arrayContaining(["ai-old-39", "ai-old-38", "ai-new-3"]));
    expect(merged.map((r) => r.id)).not.toContain("ai-old-34");
  });

  let saved, store;
  beforeEach(() => {
    saved = new Map();
    store = {
      get: vi.fn(async (k) => saved.get(k) ?? null),
      set: vi.fn(async (k, v) => void saved.set(k, v)),
      del: vi.fn(async (k) => void saved.delete(k)),
    };
  });

  it("comes back after a restart, and reset erases it", async () => {
    await expect(loadIdeas(byId, store)).resolves.toEqual({ ideas: [], readable: true });
    await saveIdeas([idea("ai-one")], store);
    await expect(loadIdeas(byId, store)).resolves.toMatchObject({ ideas: [{ id: "ai-one" }], readable: true });
    await forgetIdeas(store);
    expect(saved.has(IDEAS_KEY)).toBe(false);
  });

  it("is checked again on load, without the person's rules", async () => {
    const stale = { ...idea("ai-stale"), ingredients: [{ id: "discontinued", qty: 1, unit: "g" }, { id: "rice", qty: 1, unit: "g" }] };
    const stranger = { ...idea("carbonara") };
    saved.set(IDEAS_KEY, [null, "x", stale, stranger, idea("ai-fine"), idea("ai-fine"), { ...idea("ai-photo"), photo: "https://example.test/x.jpg" }]);
    const { ideas } = await loadIdeas(byId, store);
    expect(ideas.map((r) => [r.id, r.photo, r.ai])).toEqual([["ai-fine", null, true], ["ai-photo", null, true]]);
  });

  it("says when storage cannot be read, so it is not written over", async () => {
    saved.set(IDEAS_KEY, { not: "a list" });
    await expect(loadIdeas(byId, store)).resolves.toEqual({ ideas: [], readable: false });
    store.get.mockRejectedValue(new Error("broken"));
    await expect(loadIdeas(byId, store)).resolves.toEqual({ ideas: [], readable: false });
    expect(store.set).not.toHaveBeenCalled();
  });
});

describe("asking", () => {
  let now, ask, add, changes, refused, requests, answer, fail;
  const view = () => changes.at(-1);

  beforeEach(() => {
    now = { code: "code-one", profile: nobody, fridge: { rice: {} }, plan: [], extras: {}, byId, recipes: library };
    ask = vi.fn(() => new Promise((resolve, reject) => ([answer, fail] = [resolve, reject])));
    add = vi.fn();
    changes = [];
    refused = vi.fn();
    requests = ideaRequests({ read: () => now, ask, add, onChange: (v) => changes.push(v), onRefused: refused });
  });
  const failure = (code) => Object.assign(new Error(code), { code });

  it("asks once at a time and keeps what passes", async () => {
    const first = requests.start();
    await requests.start();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0].slice(0, 2)).toEqual(["code-one", "recipes"]);
    expect(view().status).toBe("waiting");
    answer({ recipes: [row(), titled(1, { steps: { en: ["Cook rice.", "Add ham."], fr: ["Cuisez.", "Servez."] } })] });
    await first;
    expect(add.mock.calls[0][0].map((r) => r.id)).toEqual(["ai-buttery-carrot-rice"]);
    expect(view()).toEqual({ status: "done", error: null, fresh: ["ai-buttery-carrot-rice"], told: false });
    requests.told();
    expect(view().told).toBe(true);
    requests.start();
    expect(view()).toEqual({ ...NO_REQUEST, status: "waiting" });
  });

  it("applies the rules as they are when the answer arrives", async () => {
    const pending = requests.start();
    now = { ...now, profile: person({ allergies: ["milk"] }) };
    answer({ recipes: [row()] });
    await pending;
    expect(add).not.toHaveBeenCalled();
    expect(view()).toMatchObject({ status: "error", error: "ai_bad_answer" });
  });

  it("throws the answer away after a sign-out or reset", async () => {
    const pending = requests.start();
    requests.drop();
    answer({ recipes: [row()] });
    await pending;
    expect(add).not.toHaveBeenCalled();
    expect(view()).toEqual(NO_REQUEST);
  });

  it("throws the answer away when the code has changed, and a late one does not disturb the next", async () => {
    const old = requests.start();
    const oldAnswer = answer;
    requests.drop();
    now = { ...now, code: "code-two" };
    const next = requests.start();
    oldAnswer({ recipes: [row()] });
    await old;
    expect(add).not.toHaveBeenCalled();
    expect(view().status).toBe("waiting");
    now = { ...now, code: null };
    answer({ recipes: [row()] });
    await next;
    expect(add).not.toHaveBeenCalled();
  });

  it("reports errors and can try again", async () => {
    for (const code of ["offline", "daily_limit", "ai_busy", "not_found"]) {
      const pending = requests.start();
      fail(failure(code));
      await pending;
      expect(view()).toMatchObject({ status: "error", error: code });
    }
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it("signs out a refused code", async () => {
    const pending = requests.start();
    fail(failure("bad_code"));
    await pending;
    expect(refused).toHaveBeenCalledWith("code-one");
    expect(view()).toEqual(NO_REQUEST);
  });

  it("does not ask without a code", async () => {
    now = { ...now, code: undefined };
    await requests.start();
    expect(ask).not.toHaveBeenCalled();
  });
});
