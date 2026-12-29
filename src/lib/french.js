// The sentence shown to shop staff. frArticle is one of "le", "la", "l'", "les".
const NNBSP = "\u202f"; // French puts a narrow space before "?"

export function withArticle(ingredient) {
  const { frArticle, fr } = ingredient;
  return frArticle === "l'" ? `l’${fr}` : `${frArticle} ${fr}`;
}

export function askFrench(ingredient) {
  const verb = ingredient.frArticle === "les" ? "se trouvent" : "se trouve";
  return `Bonjour, où ${verb} ${withArticle(ingredient)}, s’il vous plaît${NNBSP}?`;
}

export function askDutch(ingredient) {
  return `Goeiedag, waar vind ik ${ingredient.nl}, alstublieft?`;
}

export const capitalize = (text) => (text ? text[0].toLocaleUpperCase("fr") + text.slice(1) : "");
