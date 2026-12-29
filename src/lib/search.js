/** Lower case without accents, so "creme" finds "crème" and "oeuf" finds "œuf". */
export const fold = (text) =>
  text.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** An ingredient matches in any of the three languages. */
export function matchesSearch(ingredient, query) {
  const q = fold(query.trim());
  return !q || [ingredient.en, ingredient.fr, ingredient.nl].some((name) => fold(name).includes(q));
}
