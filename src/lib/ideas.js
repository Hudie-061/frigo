// New recipe ideas written by Gemini: what is asked, what is accepted and what stays on the device.
// No React here. The code decides what may be shown, never the AI.
import { kv } from "./db.js";
import { hasAppliances, isAllowed, portionsFor, swapRule } from "./match.js";
import { isoDate } from "./plan.js";
import { recipeProblems, TONES } from "./recipeCheck.js";

export const IDEAS_KEY = "ideas";
export const MAX_IDEAS = 40;
/** How many allowed things the fridge needs before asking makes sense. */
export const MIN_PRODUCTS = 3;
const MAX_HAVE = 120;
const MAX_PORTIONS = 12;

/** What is in the fridge and fits this person's allergies, diets and dislikes. */
export function fridgeProducts(fridge, profile, byId) {
  const canUse = swapRule(profile, byId);
  return Object.keys(fridge).filter((id) => byId[id] && canUse(id));
}

/**
 * What the Worker gets. Only products this person may eat are offered: allergies, diets, dislikes,
 * the name and prices never leave the device. `recipes` are the known ones, newest ideas first.
 */
export function buildRequest({ profile, fridge, byId, recipes }) {
  const canUse = swapRule(profile, byId);
  const inFridge = fridgeProducts(fridge, profile, byId);
  return {
    products: Object.fromEntries(Object.values(byId).filter((i) => canUse(i.id)).map((i) => [i.id, i.unit])),
    fridge: inFridge,
    soon: inFridge.filter((id) => fridge[id].soon),
    appliances: profile.appliances || [],
    meals: profile.meals || [],
    moods: profile.moods || [],
    portions: Math.min(MAX_PORTIONS, portionsFor(profile)),
    have: recipes.slice(0, MAX_HAVE).map((r) => r.id),
  };
}

const TONE_BY_AISLE = { produce: "leaf", meat: "tomato", fish: "sea", dairy: "sun", bakery: "amber", grocery: "amber", canned: "cocoa" };

/** The colour behind the emoji, from the first ingredient that is more than seasoning. */
function toneFor(lines, byId) {
  const main = lines.map((l) => byId[l?.id]).find((i) => i && TONE_BY_AISLE[i.aisle]);
  const tone = TONE_BY_AISLE[main?.aisle];
  return TONES.includes(tone) ? tone : TONES[0];
}

// Pictures only: a word here would be text nobody checked.
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f)+$/u;
const emojiFor = (value) => (typeof value === "string" && value.length <= 16 && EMOJI.test(value) ? value : "🍽️");

export function slug(title) {
  const plain = String(title)
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\p{M}'’]/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "");
  return plain.slice(0, 40).replace(/-+$/, "") || "dish";
}

function freeId(title, taken) {
  const base = `ai-${slug(title)}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

const trimmed = (value) => (typeof value === "string" ? value.trim() : value);
const titleKey = (title) => String(title).trim().replace(/\s+/g, " ").toLowerCase();

/** A full recipe from one answered row. Only the known fields are taken over. */
function build(row, byId, day) {
  const lines = Array.isArray(row?.ingredients) ? row.ingredients : [];
  return {
    id: "",
    title: { en: trimmed(row?.title?.en), fr: trimmed(row?.title?.fr) },
    minutes: row?.minutes,
    servings: row?.servings,
    meals: row?.meals,
    moods: row?.moods,
    appliances: row?.appliances,
    art: { emoji: emojiFor(row?.emoji), tone: toneFor(lines, byId) },
    photo: null,
    ai: true,
    madeOn: day,
    ingredients: lines.map((l) => ({ id: l?.id, qty: l?.qty, unit: l?.unit })),
    steps: { en: row?.steps?.en, fr: row?.steps?.fr },
  };
}

/**
 * The recipes in an answer that pass every check and this person's rules. `recipes` are the known
 * ones; `taken` are further ids that must not be given again. Throws when nothing is left.
 */
export function readIdeas(answer, { profile, byId, recipes, taken = [] }, day = isoDate(new Date())) {
  const ids = new Set([...recipes.map((r) => r.id), ...taken]);
  const titles = { en: new Set(recipes.map((r) => titleKey(r.title.en))), fr: new Set(recipes.map((r) => titleKey(r.title.fr))) };
  const kept = [];
  for (const row of Array.isArray(answer?.recipes) ? answer.recipes : []) {
    const recipe = build(row, byId, day);
    if (recipeProblems(recipe, byId).length || !isAllowed(recipe, profile, byId) || !hasAppliances(recipe, profile)) continue;
    const [en, fr] = [titleKey(recipe.title.en), titleKey(recipe.title.fr)];
    if (titles.en.has(en) || titles.fr.has(fr)) continue;
    recipe.id = freeId(recipe.title.en, ids);
    ids.add(recipe.id);
    titles.en.add(en);
    titles.fr.add(fr);
    kept.push(recipe);
  }
  if (!kept.length) throw Object.assign(new Error("ai_bad_answer"), { code: "ai_bad_answer" });
  return kept;
}

/** Recipes the week or the shopping list still points at. */
export function usedIds({ plan, extras }) {
  return new Set([...plan.map((e) => e.recipeId), ...Object.keys(extras).map((key) => key.split(":")[0])]);
}

/** Newest first, at most MAX_IDEAS. Those in use, and the ones just made, are never dropped. */
export function mergeIdeas(old, fresh, used) {
  const made = new Set(fresh.map((r) => r.id));
  const all = [...fresh, ...old.filter((r) => !made.has(r.id))];
  const stays = (r) => made.has(r.id) || used.has(r.id);
  let room = MAX_IDEAS - all.filter(stays).length;
  return all.filter((r) => stays(r) || room-- > 0);
}

/**
 * The ideas saved on this device that still pass the checks (the data may have changed; the person's
 * rules are applied live, like for any recipe). `readable: false` means: never write over it.
 */
export async function loadIdeas(byId, store = kv) {
  try {
    const saved = (await store.get(IDEAS_KEY)) ?? [];
    if (!Array.isArray(saved)) return { ideas: [], readable: false };
    const seen = new Set();
    const ideas = saved
      .filter((r) => /^ai-[a-z0-9-]{1,60}$/.test(r?.id) && !recipeProblems(r, byId).length && !seen.has(r.id) && seen.add(r.id))
      .map((r) => ({ ...r, photo: null, ai: true }));
    return { ideas, readable: true };
  } catch {
    return { ideas: [], readable: false };
  }
}

export const saveIdeas = (ideas, store = kv) => store.set(IDEAS_KEY, ideas);
export const forgetIdeas = (store = kv) => store.del(IDEAS_KEY);

export const NO_REQUEST = { status: "idle", error: null, fresh: [], told: false };

/**
 * One request at a time, kept outside the screens so it survives moving around the app.
 * read(): { code, profile, fridge, plan, extras, byId, recipes } as they are now.
 * ask: callTask. add(recipes) keeps them. onChange gets { status, error, fresh, told }.
 */
export function ideaRequests({ read, ask, add, onChange, onRefused }) {
  let current = null;
  let view = NO_REQUEST;
  const show = (patch) => onChange((view = { ...NO_REQUEST, ...patch }));

  return {
    async start() {
      const now = read();
      if (current || !now.code) return;
      const job = { code: now.code };
      current = job;
      // Thrown away: after drop() (signed out, reset), or when the code is no longer the same.
      const theirs = () => current === job && read().code === job.code;
      show({ status: "waiting" });
      try {
        const answer = await ask(job.code, "recipes", buildRequest(now));
        if (!theirs()) return;
        const latest = read();
        const fresh = readIdeas(answer, { ...latest, taken: usedIds(latest) });
        add(fresh);
        show({ status: "done", fresh: fresh.map((r) => r.id) });
      } catch (error) {
        if (!theirs()) return;
        if (error.code !== "bad_code") return show({ status: "error", error: error.code || "server" });
        show(NO_REQUEST);
        onRefused(job.code);
      } finally {
        if (current === job) current = null;
      }
    },
    /** Whatever is on its way is not wanted any more. */
    drop() {
      current = null;
      show(NO_REQUEST);
    },
    /** The "3 new ideas" message has been shown. */
    told() {
      if (view.status === "done" && !view.told) show({ ...view, told: true });
    },
  };
}
