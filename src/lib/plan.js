// Pure week planning and shopping-list building.
import { allowedRecipes, matchRecipe, portionsFor, scaleQty, swapRule } from "./match.js";

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The chosen weekdays within the next seven days, starting today. */
export function upcomingDays(days, today) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const day = WEEKDAYS[(date.getDay() + 6) % 7];
    if (days.includes(day)) out.push({ day, date: isoDate(date) });
  }
  return out;
}

export function slotsFor(meals) {
  const slots = [];
  if (meals.includes("lunch") || meals.includes("lunchbox")) slots.push("lunch");
  if (meals.includes("dinner") || meals.includes("mealprep") || !slots.length) slots.push("dinner");
  return slots;
}

function score(recipe, profile, fridge, used, canSwap) {
  const match = matchRecipe(recipe, fridge, canSwap);
  const mood = recipe.moods.filter((m) => profile.moods.includes(m)).length;
  return mood * 3 + match.soonCount * 4 + match.haveCount - match.missing.length - (used[recipe.id] || 0) * 20;
}

/** Candidates for a slot, best first. Already allergy/diet/dislike/appliance filtered. */
export function candidates(recipes, byId, profile, fridge, slot, used = {}) {
  const allowed = allowedRecipes(recipes, profile, byId);
  const canSwap = swapRule(profile, byId);
  const fitting = allowed.filter((r) => r.meals.some((m) => m === slot || (slot === "lunch" && m === "lunchbox")));
  return fitting
    .map((r) => [r, score(r, profile, fridge, used, canSwap)])
    .sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id))
    .map(([r]) => r);
}

/**
 * Entries: { date, day, slot, recipeId, leftover }.
 * With meal prep (or every other lunch) a lunch is the leftovers of the previous planned dinner.
 */
export function buildPlan({ recipes, byId, profile, fridge, today }) {
  const slots = slotsFor(profile.meals);
  const prep = profile.meals.includes("mealprep");
  const used = {};
  const plan = [];
  let lastDinner = null;

  upcomingDays(profile.days, today).forEach(({ day, date }, index) => {
    for (const slot of slots) {
      const wantsLeftover = slot === "lunch" && lastDinner && (prep || index % 2 === 1);
      if (wantsLeftover) {
        plan.push({ date, day, slot, recipeId: lastDinner, leftover: true });
        continue;
      }
      const best = candidates(recipes, byId, profile, fridge, slot, used)[0];
      if (!best) continue;
      used[best.id] = (used[best.id] || 0) + 1;
      plan.push({ date, day, slot, recipeId: best.id, leftover: false });
      if (slot === "dinner") lastDinner = best.id;
    }
  });
  return plan;
}

/** The index of the dinner that a leftover lunch comes from. */
function sourceIndex(plan, index) {
  for (let i = index - 1; i >= 0; i--) {
    if (plan[i].slot === "dinner" && plan[i].recipeId === plan[index].recipeId) return i;
  }
  return -1;
}

/** Replace one meal. Leftover lunches that came from it follow along. */
export function swapMeal(plan, index, recipeId) {
  const followers = plan.map((e, i) => e.leftover && sourceIndex(plan, i) === index);
  return plan.map((entry, i) => {
    if (i === index) return { ...entry, recipeId, leftover: false };
    return followers[i] ? { ...entry, recipeId } : entry;
  });
}

/** Portions to cook for a planned entry: double when it also feeds a leftover lunch. */
export function portionsForEntry(plan, index, profile) {
  const base = portionsFor(profile);
  if (plan[index].leftover) return base;
  const feeds = plan.filter((e, i) => e.leftover && sourceIndex(plan, i) === index).length;
  return base * (1 + feeds);
}

/** Total amounts to buy for the planned meals: { [ingredientId]: { [unit]: qty } }. */
export function planNeeds(plan, recipesById, fridge, profile, byId) {
  const needs = {};
  const canSwap = byId ? swapRule(profile, byId) : null;
  plan.forEach((entry, index) => {
    const recipe = recipesById[entry.recipeId];
    if (!recipe || entry.leftover) return;
    const portions = portionsForEntry(plan, index, profile);
    for (const line of matchRecipe(recipe, fridge, canSwap).missing) {
      const units = (needs[line.id] ||= {});
      units[line.unit] = (units[line.unit] || 0) + scaleQty(line.qty, line.unit, recipe.servings, portions);
    }
  });
  return needs;
}

/**
 * The shopping list: what the plan needs plus what was added from recipes.
 * Extras are { "recipeId:ingredientId": { id, qty, unit } }. A recipe that is already planned
 * does not count twice (the larger amount wins); any other recipe comes on top of the plan.
 */
export function mergeList(needs, extras, dismissed, fridge, plannedRecipes = new Set()) {
  const planned = {};
  const other = {};
  for (const [key, { id, qty, unit }] of Object.entries(extras)) {
    const units = ((plannedRecipes.has(key.split(":")[0]) ? planned : other)[id] ||= {});
    units[unit] = (units[unit] || 0) + qty;
  }
  const ids = [...new Set([...Object.keys(needs), ...Object.keys(planned), ...Object.keys(other)])];
  return ids
    .filter((id) => !dismissed[id] && !fridge[id])
    .map((id) => {
      const units = { ...needs[id] };
      for (const [unit, qty] of Object.entries(planned[id] || {})) units[unit] = Math.max(units[unit] || 0, qty);
      for (const [unit, qty] of Object.entries(other[id] || {})) units[unit] = (units[unit] || 0) + qty;
      // Nobody buys half a courgette: countable things are rounded up.
      const whole = (unit, qty) => (["pc", "clove", "slice"].includes(unit) ? Math.ceil(qty) : qty);
      return { id, amounts: Object.entries(units).map(([unit, qty]) => ({ unit, qty: whole(unit, qty) })) };
    });
}
