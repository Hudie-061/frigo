// Shows what each shop returned for each ingredient, to choose products by eye.
//   node catalog/review.mjs [id ...]
import fs from "node:fs";
import { readHits, unitPriceAgrees } from "./lib.mjs";

const ingredients = JSON.parse(fs.readFileSync(new URL("../src/data/ingredients.json", import.meta.url), "utf8"));
const hits = readHits();
const only = process.argv.slice(2);

// The probe's queries, so its Delhaize results show under their ingredient.
const PROBE = { lait: "milk", oeufs: "eggs", beurre: "butter", spaghetti: "spaghetti", riz: "rice", "pommes de terre": "potatoes", tomates: "cherry-tomatoes", oignons: "onions" };

for (const i of ingredients) {
  if (only.length && !only.includes(i.id)) continue;
  console.log(`\n## ${i.id} (${i.fr}, ${i.unit})`);
  for (const shop of ["colruyt", "delhaize"]) {
    const list = hits.filter((h) => h.shop === shop && (h.ids.includes(i.id) || (h.source === "probe" && PROBE[h.q] === i.id)));
    for (const h of list) {
      const ok = h.size ? unitPriceAgrees(h.price, h.size, h.unit, h.unitPrice) : null;
      const flags = [
        !h.size && "NOSIZE", ok === false && "MISMATCH", ok === null && h.size && "unchecked",
        h.card && `card ${h.card.price}`, h.openDiscount && "DISCOUNT", !h.inStock && "nostock",
      ].filter(Boolean).join(",");
      const up = h.unitPrice ? `${h.unitPrice.value}/${h.unitPrice.unit}` : "-";
      const category = shop === "delhaize" ? h.category.slice(0, 14) : h.category.slice(0, 14);
      console.log(`${shop[0].toUpperCase()} ${h.pid} ${h.name} | ${h.raw || "-"} | ${h.price} | ${up} | ${category}${flags ? ` [${flags}]` : ""}`);
    }
    if (!list.length) console.log(`${shop[0].toUpperCase()} -`);
  }
}
