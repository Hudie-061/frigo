// Pure recipe logic: what may be shown, what is in the fridge, what is missing.
// Exclusions are derived only from ingredient data. Recipes carry no diet or allergen flags.

export const ALLERGENS = [
  // The 14 EU allergens, most common first.
  "gluten", "milk", "eggs", "peanuts", "nuts", "soybeans", "fish",
  "crustaceans", "sesame", "molluscs", "celery", "mustard", "sulphites", "lupin",
];

const MEAT = ["meat", "pork"];
const SEA = ["fish", "shellfish"];

// Each diet answers one question: is this ingredient forbidden?
export const DIETS = {
  vegetarian: (i) => [...MEAT, ...SEA].includes(i.source),
  vegan: (i) => i.source !== "plant",
  pescatarian: (i) => MEAT.includes(i.source),
  "gluten-free": (i) => i.allergens.includes("gluten"),
  "dairy-free": (i) => i.allergens.includes("milk"),
  "no-pork": (i) => i.source === "pork",
};

/** A dislike is an ingredient id, or "group:<name>" covering every ingredient in that group. */
export function dislikeMatches(dislike, ingredient) {
  if (!dislike.startsWith("group:")) return ingredient.id === dislike;
  return ingredient.groups.includes(dislike.slice(6));
}

const unique = (list) => [...new Set(list)];

/** Every reason this recipe must be hidden for this person. */
export function recipeBlockers(recipe, profile, byId) {
  const allergies = profile.allergies || [];
  const diets = profile.diets || [];
  const dislikes = profile.dislikes || [];
  const found = { allergens: [], diets: [], dislikes: [], unknown: [] };

  for (const { id } of recipe.ingredients) {
    const ingredient = byId[id];
    if (!ingredient) {
      found.unknown.push(id);
      continue;
    }
    found.allergens.push(...ingredient.allergens.filter((a) => allergies.includes(a)));
    found.diets.push(...diets.filter((d) => DIETS[d]?.(ingredient)));
    if (dislikes.some((d) => dislikeMatches(d, ingredient))) found.dislikes.push(id);
  }
  return {
    allergens: unique(found.allergens),
    diets: unique(found.diets),
    dislikes: unique(found.dislikes),
    unknown: found.unknown,
  };
}

/** Allergies, diet and dislikes are hard rules. Unknown ingredients fail closed when any rule is set. */
export function isAllowed(recipe, profile, byId) {
  const b = recipeBlockers(recipe, profile, byId);
  const hasRules = [profile.allergies, profile.diets, profile.dislikes].some((l) => l?.length);
  if (b.unknown.length && hasRules) return false;
  return !b.allergens.length && !b.diets.length && !b.dislikes.length;
}

/** An empty appliance list means "not answered", so nothing is hidden. */
export function hasAppliances(recipe, profile) {
  const owned = profile.appliances || [];
  if (!owned.length) return true;
  return recipe.appliances.every((a) => owned.includes(a));
}

export function allowedRecipes(recipes, profile, byId) {
  return recipes.filter((r) => isAllowed(r, profile, byId) && hasAppliances(r, profile));
}

/** Allergens of this person that an ingredient contains, for warnings on list and product screens. */
export function allergenHits(ingredient, profile) {
  return ingredient ? ingredient.allergens.filter((a) => profile.allergies?.includes(a)) : [];
}

// Food that does the same job in the same amount, so nobody is sent out for pasta with spaghetti at home.
// Nothing here needs a longer or hotter cooking than what it replaces.
const SAME_JOB = [
  ["pasta", "spaghetti"], ["olive-oil", "sunflower-oil"], ["onions", "shallots"], ["lemons", "limes"],
  ["cream", "creme-fraiche"], ["minced-beef", "minced-mix"], ["tomatoes", "cherry-tomatoes"],
  ["grated-cheese", "gouda"], ["kidney-beans", "white-beans"],
];

/** May this product stand in for another? Only when the person's own rules allow it. */
export const swapRule = (profile, byId) => (id) => isAllowed({ ingredients: [{ id }] }, profile, byId);

function standIn(id, fridge, canSwap) {
  const pair = SAME_JOB.find((p) => p.includes(id));
  const other = pair?.[pair[0] === id ? 1 : 0];
  return other && fridge[other] && canSwap(other) ? other : null;
}

/**
 * What is in the fridge and what is missing. Without `canSwap` (see swapRule) nothing stands in for
 * anything. A "have" line that relies on another product carries it as `instead`.
 */
export function matchRecipe(recipe, fridge, canSwap = null) {
  const have = [];
  const missing = [];
  for (const line of recipe.ingredients) {
    const instead = !fridge[line.id] && canSwap ? standIn(line.id, fridge, canSwap) : null;
    if (instead) have.push({ ...line, instead });
    else (fridge[line.id] ? have : missing).push(line);
  }
  return {
    recipe,
    have,
    missing,
    haveCount: have.length,
    total: recipe.ingredients.length,
    soonCount: have.filter((l) => fridge[l.instead ?? l.id]?.soon).length,
  };
}

/** Three groups, best first: more "use soon" items, then fewer missing, then quicker. */
export function groupMatches(matches) {
  const sorted = [...matches].sort(
    (a, b) => b.soonCount - a.soonCount || a.missing.length - b.missing.length || a.recipe.minutes - b.recipe.minutes
  );
  return {
    ready: sorted.filter((m) => m.missing.length === 0),
    few: sorted.filter((m) => m.missing.length >= 1 && m.missing.length <= 2),
    shop: sorted.filter((m) => m.missing.length > 2),
  };
}

/** Adults eat one portion, kids a bit less. */
export function portionsFor(profile) {
  return Math.max(1, Math.round((profile.adults || 0) + (profile.kids || 0) * 0.6));
}

/** Rescale an amount and round it to something a person can measure. */
export function scaleQty(qty, unit, fromServings, toServings) {
  if (fromServings === toServings) return qty;
  const raw = (qty * toServings) / fromServings;
  if (unit === "g" || unit === "ml") return raw >= 20 ? Math.round(raw / 5) * 5 : Math.max(1, Math.round(raw));
  return Math.max(0.5, Math.round(raw * 2) / 2);
}

/** Labels for a card, derived from the ingredients. */
export function dietTags(recipe, byId) {
  const list = recipe.ingredients.map((l) => byId[l.id]);
  if (list.some((i) => !i)) return [];
  const passes = (diet) => !list.some(DIETS[diet]);
  const tags = [];
  if (passes("vegan")) tags.push("vegan");
  else if (passes("vegetarian")) tags.push("vegetarian");
  else if (passes("pescatarian")) tags.push("pescatarian");
  if (passes("gluten-free")) tags.push("gluten-free");
  return tags;
}
