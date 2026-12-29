// Plain text for Copy and Share. The French shelf name is always there, for the shop.
import { formatAmounts } from "./format.js";
import { capitalize } from "./french.js";

export function listText({ items, byId, ticked, aisles, lang, nameOf, t }) {
  const blocks = aisles.map((aisle) => {
    const group = items.filter((i) => byId[i.id].aisle === aisle);
    if (!group.length) return null;
    const lines = group.map((item) => {
      const ingredient = byId[item.id];
      const shelf = lang === "fr" ? "" : ` (${capitalize(ingredient.fr)})`;
      return `${ticked[item.id] ? "✓" : "☐"} ${nameOf(ingredient)}${shelf} — ${formatAmounts(item.amounts, lang, t)}`;
    });
    return [t(`aisle.${aisle}`), ...lines].join("\n");
  });
  return [t("list.title"), ...blocks.filter(Boolean)].join("\n\n");
}
