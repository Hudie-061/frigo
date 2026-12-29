// Frigo's own recipes: written for this app, shipped with it, free and available offline.
// Every one passes src/lib/recipeCheck.js (see recipes.test.js).
import classics from "./classics.json";
import green from "./green.json";
import mains from "./mains.json";

export const recipes = [...classics, ...mains, ...green];
