import { describe, expect, it, vi } from "vitest";
import ingredients from "../data/ingredients.json";
import en from "../i18n/en.js";
import { buildPrefsFile, deliverFile, MAX_BYTES, MEALS, MOODS, nextProfile, parsePrefs, RANGES, undoActions } from "./prefsFile.js";
import { initialState, reducer } from "./state.js";

const byId = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const DAY = new Date(2026, 11, 29);

const person = (lang = "en") => ({
  ...initialState(lang),
  session: { name: "Zébulon", code: "SECRET-CODE-4711" },
  onboarded: true,
  profile: {
    adults: 3,
    kids: 2,
    meals: ["mealprep", "lunch"],
    days: ["sun", "mon"],
    budget: 130,
    moods: ["asian", "low-cal"],
    diets: ["no-pork", "gluten-free"],
    dislikes: ["group:olives", "honey", "group:seafood"],
    allergies: ["peanuts", "milk"],
    appliances: [],
    shops: ["delhaize"],
  },
  fridge: { eggs: {}, milk: { soon: true }, bread: { soon: false } },
  extras: { "r:apples": { id: "apples", qty: 2, unit: "pc" } },
});

const json = (patch = {}, profile = {}) => ({
  app: "frigo",
  version: 1,
  saved: "2026-12-29",
  lang: "en",
  profile: { ...person().profile, ...profile },
  fridge: { eggs: {} },
  ...patch,
});
const read = (data) => parsePrefs(typeof data === "string" ? data : JSON.stringify(data), byId);
const fenced = (data) => `# Hello\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`;

describe("saving preferences", () => {
  it.each(["en", "fr"])("comes back exactly as it was (%s)", (lang) => {
    const state = person(lang);
    const file = buildPrefsFile(state, byId, DAY);
    expect(file.name).toBe("frigo-preferences-2026-12-29.md");
    const parsed = parsePrefs(file.text, byId);
    expect(parsed).toMatchObject({ ok: true, saved: "2026-12-29", problems: [] });
    expect(parsed.profile).toEqual(state.profile);
    expect(parsed.fridge).toEqual(state.fridge);
    expect(nextProfile(initialState().profile, parsed)).toEqual(state.profile);
  });

  it.each(["en", "fr"])("never holds the access code or the name (%s)", (lang) => {
    const { text } = buildPrefsFile(person(lang), byId, DAY);
    expect(text).not.toContain("SECRET-CODE-4711");
    expect(text).not.toContain("4711");
    expect(text).not.toContain("Zébulon");
    expect(text).not.toMatch(/session|"code"|"name"/);
    expect(text).not.toContain("apples"); // nor the list
    const data = JSON.parse(text.split("```json\n")[1].split("\n```")[0]);
    expect(Object.keys(data)).toEqual(["app", "version", "saved", "lang", "profile", "fridge"]);
    expect(Object.keys(data.profile).sort()).toEqual(Object.keys(initialState().profile).sort());
  });

  it("reads well for a person", () => {
    const english = buildPrefsFile(person("en"), byId, DAY).text;
    expect(english).toContain("# My Frigo preferences");
    expect(english).toContain("- Allergies: Peanuts, Milk");
    expect(english).toContain("- Meals: Lunch, Meal prep");
    expect(english).toContain("- Milk (use soon)");
    const french = buildPrefsFile(person("fr"), byId, DAY).text;
    expect(french).toContain("Enregistré le 29 décembre 2026");
    expect(french).toContain("- Allergies\u202f: Arachides");
    expect(french).toContain("- Œufs");
    for (const text of [english, french]) expect(text).not.toMatch(/(building|profile|allergen|group|diet|mood|appliance|day|onb)\.[a-z]/i);
  });

  it("ignores the readable part when reading", () => {
    const { text } = buildPrefsFile(person(), byId, DAY);
    const parsed = parsePrefs(text.replace("Peanuts, Milk", "None"), byId);
    expect(parsed.profile.allergies).toEqual(["peanuts", "milk"]);
  });
});

describe("loading a file", () => {
  it("copes with Windows line ends, a byte order mark and bare JSON", () => {
    const { text } = buildPrefsFile(person(), byId, DAY);
    for (const variant of [`\uFEFF${text.replace(/\n/g, "\r\n")}`, JSON.stringify(json()), `\uFEFF  ${JSON.stringify(json(), null, 2)}\r\n`]) {
      expect(read(variant).ok, variant.slice(0, 30)).toBe(true);
    }
  });

  it("takes the last JSON block", () => {
    const text = `${fenced(json({}, { adults: 1 }))}\n${fenced(json({}, { adults: 7 }))}`;
    expect(read(text).profile.adults).toBe(7);
  });

  it.each([
    ["", "empty"],
    ["  \n\r\n ", "empty"],
    ["\uFEFF", "empty"],
    ["My shopping: eggs, milk", "notFound"],
    ["{ not json", "damaged"],
    [fenced(json()).replace('"app"', "“app”"), "damaged"], // smart quotes are not repaired
    [fenced(json()).slice(0, 120), "damaged"], // cut off
    [`${fenced(json())}\n\`\`\`json\n{`, "damaged"],
    ["x".repeat(MAX_BYTES + 1), "tooBig"],
    ["é".repeat(MAX_BYTES / 2 + 1), "tooBig"],
    [JSON.stringify(json({ app: "capsule" })), "wrongApp"],
    [fenced([1, 2]), "wrongApp"],
    [fenced(null), "wrongApp"],
    [JSON.stringify(json({ version: 2 })), "newer"],
    [JSON.stringify(json({ version: "1" })), "damaged"],
    [JSON.stringify(json({ version: 0 })), "damaged"],
    [JSON.stringify(json({ profile: undefined })), "noProfile"],
    [JSON.stringify(json({ profile: [] })), "noProfile"],
    [JSON.stringify(json({}, { allergies: undefined })), "noProfile"],
    [JSON.stringify(json({}, { allergies: null })), "noProfile"],
  ])("refuses %#: %j", (input, error) => {
    expect(read(input)).toEqual({ ok: false, error });
  });

  it("stays quick on a file full of open fences and deep nesting", () => {
    const start = Date.now();
    expect(read("```json\n```\n".repeat(15000)).ok).toBe(false);
    expect(read(`{"app":"frigo","version":1,"profile":{"allergies":[${"[".repeat(50000)}${"]".repeat(50000)}]}}`).ok).toBeTypeOf("boolean");
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

describe("allergies, diet and dislikes", () => {
  const current = { ...initialState().profile, allergies: ["sesame"], diets: ["vegan"], dislikes: ["garlic"] };

  it("reports an unknown allergy and keeps what is set now", () => {
    const parsed = read(json({}, { allergies: ["milk", "kiwi", "Gluten", "constructor"] }));
    expect(parsed.problems).toEqual([{ field: "allergies", values: ["kiwi", "Gluten", "constructor"] }]);
    expect(parsed.profile.allergies).toEqual(["milk"]);
    expect(nextProfile(current, parsed).allergies).toEqual(["sesame", "milk"]);
    expect(nextProfile(current, parsed).diets).toEqual(["no-pork", "gluten-free"]); // the sound ones are replaced
  });

  it.each([
    ["allergies", "milk", ["milk"]],
    ["allergies", { milk: true }, ["{…}"]],
    ["allergies", [["milk"], 5, null], ["[…]", "5", "null"]],
    ["diets", ["keto", "toString"], ["keto", "toString"]],
    ["diets", true, ["true"]],
    ["diets", undefined, []],
    ["dislikes", ["group:cheese", "kiwi", "__proto__", "group:constructor"], ["group:cheese", "kiwi", "__proto__", "group:constructor"]],
    ["dislikes", undefined, []],
  ])("flags a wrong %s: %j", (field, value, values) => {
    const parsed = read(json({}, { [field]: value }));
    expect(parsed.problems).toEqual([{ field, values }]);
    expect(nextProfile(current, parsed)[field]).toEqual(current[field]);
  });

  it("keeps long or many unknown values short", () => {
    const parsed = read(json({}, { allergies: Array.from({ length: 40 }, (_, i) => `${i}-${"z".repeat(200)}`) }));
    expect(parsed.problems[0].values).toHaveLength(6);
    expect(parsed.problems[0].values[0].length).toBeLessThan(40);
  });

  it("knows every dislike group and ingredient", () => {
    const all = [...Object.keys(en.group).map((g) => `group:${g}`), ...ingredients.map((i) => i.id)];
    const parsed = read(json({}, { dislikes: all }));
    expect(parsed.problems).toEqual([]);
    expect(parsed.profile.dislikes).toEqual(all);
    for (const i of ingredients) for (const g of i.groups) expect(Object.keys(en.group)).toContain(g);
  });
});

describe("other fields", () => {
  const current = person().profile;

  it("offer the same choices as the app", () => {
    expect([...MOODS].sort()).toEqual(Object.keys(en.mood).sort());
    for (const meal of MEALS) expect(en.onb.meals[meal]).toBeDefined();
  });

  it("accept the onboarding ranges only", () => {
    for (const [field, [min, max]] of Object.entries(RANGES)) {
      for (const ok of [min, max]) expect(read(json({}, { [field]: ok })).profile[field]).toBe(ok);
      for (const bad of [min - 1, max + 1, min + 0.5, String(min), null, 1e99]) {
        const parsed = read(json({}, { [field]: bad }));
        expect(parsed.profile, `${field} ${bad}`).not.toHaveProperty(field);
        expect(nextProfile(current, parsed)[field]).toBe(current[field]);
      }
    }
  });

  it("drop unknown choices and never leave meals, days or shops empty", () => {
    const parsed = read(json({}, { meals: ["brunch"], days: [], shops: "lidl", moods: ["angry", "quick"], appliances: ["grill"] }));
    const next = nextProfile(current, parsed);
    expect(next.meals).toEqual(current.meals);
    expect(next.days).toEqual(current.days);
    expect(next.shops).toEqual(current.shops);
    expect(next.moods).toEqual(["quick"]);
    expect(next.appliances).toEqual([]);
  });

  it("keeps only known food in the fridge, with only the soon mark", () => {
    const fridge = { eggs: { soon: "yes", note: "x" }, milk: null, bread: { soon: true, extra: 1 }, kiwi: {}, constructor: {}, toString: {} };
    expect(read(json({ fridge })).fridge).toEqual({ eggs: {}, milk: {}, bread: { soon: true } });
    for (const bad of [undefined, null, [], "eggs"]) expect(read(json({ fridge: bad })).fridge).toBeNull();
  });

  it("cannot pollute objects", () => {
    const evil = `{"app":"frigo","version":1,"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},
      "profile":{"allergies":[],"diets":[],"dislikes":[],"__proto__":{"adults":5},"constructor":1,"session":{"code":"x"}},
      "fridge":{"__proto__":{"soon":true},"constructor":{"prototype":{"polluted":1}},"eggs":{"__proto__":{"soon":true}}}}`;
    const parsed = read(evil);
    expect({}.polluted).toBeUndefined();
    expect(Object.keys(parsed.profile).sort()).toEqual(["allergies", "diets", "dislikes"]);
    expect(Object.getPrototypeOf(parsed.profile)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(parsed.fridge)).toBe(Object.prototype);
    expect(parsed.fridge).toEqual({ eggs: {} });
    expect(parsed.fridge.eggs.soon).toBeUndefined();
  });

  it("ignores a date that is not one", () => {
    for (const saved of ["2026-13-01", "2026-02-30", "yesterday", 5, undefined]) expect(read(json({ saved })).saved).toBeNull();
  });
});

describe("undo", () => {
  const apply = (state, actions) => actions.reduce(reducer, state);

  it("puts the profile and fridge back, and keeps what happened since", () => {
    const before = person();
    const loaded = { ...before, profile: initialState().profile, fridge: { apples: {}, eggs: { soon: true } } };
    const later = reducer(loaded, { type: "list/tick", id: "milk" });
    const undone = apply(later, undoActions(before, loaded));
    expect(undone.profile).toEqual(before.profile);
    expect(undone.fridge).toEqual({ eggs: {}, milk: { soon: true }, bread: {} });
    expect(undone.ticked).toEqual({ milk: true });
    expect(undone.session).toBe(before.session);
  });

  it("leaves the fridge alone when it was not replaced", () => {
    const before = person();
    const after = { profile: initialState().profile, fridge: before.fridge };
    expect(undoActions(before, after)).toEqual([{ type: "profile", patch: before.profile }]);
  });
});

describe("handing the file over", () => {
  const file = { name: "frigo-preferences-2026-12-29.md", text: "hi" };
  class FakeFile {
    constructor(parts, name, { type }) {
      Object.assign(this, { parts, name, type });
    }
  }
  const failure = (name) => Object.assign(new Error(name), { name });
  const setup = ({ coarse = true, can = () => true, share = async () => {}, download = () => {}, copy = async () => {} } = {}) => {
    const env = {
      nav: { canShare: vi.fn(({ files }) => can(files[0])), share: vi.fn(({ files }) => share(files[0])) },
      coarse,
      File: FakeFile,
      download: vi.fn(download),
      copy: vi.fn(copy),
    };
    return env;
  };

  it("shares the Markdown file on a phone, straight from the tap", async () => {
    const env = setup();
    const result = deliverFile(file, env);
    expect(env.nav.share).toHaveBeenCalledTimes(1); // before anything was awaited
    expect(await result).toBe("shared");
    expect(env.nav.share.mock.calls[0][0].files[0]).toMatchObject({ name: file.name, type: "text/markdown", parts: ["hi"] });
    expect(env.download).not.toHaveBeenCalled();
  });

  it("shares it as plain text when Markdown is not accepted", async () => {
    const refusesMarkdown = async (f) => {
      if (f.type === "text/markdown") throw failure("NotAllowedError");
    };
    for (const env of [setup({ can: (f) => f.type === "text/plain" }), setup({ share: refusesMarkdown })]) {
      expect(await deliverFile(file, env)).toBe("shared");
      expect(env.nav.share.mock.calls.at(-1)[0].files[0]).toMatchObject({ name: "frigo-preferences-2026-12-29.txt", type: "text/plain", parts: ["hi"] });
      expect(env.download).not.toHaveBeenCalled();
    }
  });

  it("does nothing more when the person closes the share sheet", async () => {
    const env = setup({ share: () => Promise.reject(failure("AbortError")) });
    expect(await deliverFile(file, env)).toBe("cancelled");
    expect(env.nav.share).toHaveBeenCalledTimes(1);
    expect(env.download).not.toHaveBeenCalled();
    expect(env.copy).not.toHaveBeenCalled();
  });

  it("downloads on a computer, without file sharing, or when sharing fails", async () => {
    const without = setup();
    without.nav = {};
    for (const env of [setup({ coarse: false }), without, setup({ can: () => false }), setup({ share: () => Promise.reject(failure("DataError")) })]) {
      expect(await deliverFile(file, env)).toBe("downloaded");
      expect(env.download).toHaveBeenCalledWith(file.name, file.text);
    }
  });

  it("copies the text as the last way, and says when nothing worked", async () => {
    const broken = () => {
      throw new Error("no");
    };
    const env = setup({ coarse: false, download: broken });
    expect(await deliverFile(file, env)).toBe("copied");
    expect(env.copy).toHaveBeenCalledWith("hi");
    expect(await deliverFile(file, setup({ coarse: false, download: broken, copy: () => Promise.reject(new Error("no")) }))).toBe("failed");
  });
});
