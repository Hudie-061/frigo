// Builds src/data/prices.json and catalog/targets.json from the saved results and the
// products picked by hand in choices.mjs, plus the Lidl leaflet offers of lidl/offers.json.
// No network.   node catalog/build.mjs   (then `npm run targets` for the Worker)
import fs from "node:fs";
import { PIECE_G } from "../src/data/pieces.js";
import { CHOICES } from "./choices.mjs";
import { PLACE_ID } from "./collect.mjs";
import { readHits, unitPriceAgrees } from "./lib.mjs";

const PRICES = new URL("../src/data/prices.json", import.meta.url);
const TARGETS = new URL("./targets.json", import.meta.url);
const read = (url) => JSON.parse(fs.readFileSync(url, "utf8"));

const ingredients = read(new URL("../src/data/ingredients.json", import.meta.url));
const hits = readHits();
const leaflets = read(new URL("./lidl/offers.json", import.meta.url));
const prices = {};
const targets = {};
const problems = [];

const unknown = Object.keys(CHOICES).filter((id) => !ingredients.some((i) => i.id === id));
if (unknown.length) problems.push(`unknown ids in choices: ${unknown.join(", ")}`);
const strays = leaflets.filter((r) => !ingredients.some((i) => i.id === r.id));
if (strays.length) problems.push(`unknown ids in lidl/offers.json: ${strays.map((r) => r.id).join(", ")}`);

/** The leaflet offers of one ingredient: per leaflet and dates only the lowest price per unit. */
function lidlOffers(id) {
  const cheapest = new Map();
  for (const { leaflet, offer } of leaflets.filter((r) => r.id === id)) {
    const key = [leaflet, offer.promoFrom, offer.promoUntil].join("|");
    const kept = cheapest.get(key);
    if (kept && kept.unit !== offer.unit) problems.push(`${id} lidl: cannot compare ${kept.unit} with ${offer.unit} (${key})`);
    if (!kept || offer.price / offer.size < kept.price / kept.size) cheapest.set(key, offer);
  }
  return [...cheapest.values()]
    .sort((a, b) => a.promoFrom.localeCompare(b.promoFrom) || a.promoUntil.localeCompare(b.promoUntil))
    .map(({ price, size, unit, date, name, url, image, card, promoFrom, promoUntil, step }) =>
      ({ price, size, unit, date, name, url, image, card, promoFrom, promoUntil, ...(step && { step }) }));
}

for (const { id, usuallyAtLidl } of ingredients) {
  targets[id] = { lidl: usuallyAtLidl };
  const lidl = lidlOffers(id);
  if (lidl.length) prices[id] = { lidl };

  for (const shop of ["colruyt", "delhaize"]) {
    let choice = CHOICES[id]?.[shop];
    if (!choice) continue;
    if (typeof choice === "string") choice = { pid: choice };
    const found = hits.filter((h) => h.shop === shop && h.pid === choice.pid);
    // The best-ranked query is the cheapest one to repeat.
    const best = [...found].sort((a, b) => a.rank - b.rank)[0];
    if (!best) {
      problems.push(`${id} ${shop}: ${choice.pid} is not in the saved results`);
      continue;
    }
    const size = choice.size ?? best.size;
    const unit = choice.unit ?? best.unit;
    if (!size || !unit || !best.price) {
      problems.push(`${id} ${shop}: no size or price (${best.name}, "${best.raw}")`);
      continue;
    }
    // The shop's own label must agree with its unit price too, also where a count of pieces replaces it.
    const disagrees =
      unitPriceAgrees(best.price, size, unit, best.unitPrice) === false ||
      (unit === "pc" && best.size && unitPriceAgrees(best.price, best.size, best.unit, best.unitPrice) === false);
    if (disagrees) {
      problems.push(`${id} ${shop}: size ${size}${unit} at ${best.price} disagrees with ${best.unitPrice.value}/${best.unitPrice.unit}`);
      continue;
    }
    const step = choice.size ? null : best.pieces ? best.pieces * PIECE_G[id] : best.step;
    if (Number.isNaN(step)) problems.push(`${id} ${shop}: sold by weight in pieces, but src/data/pieces.js has no weight`);
    (prices[id] ??= {})[shop] = {
      price: best.price, size, unit, date: best.date, name: best.name, url: best.url, image: best.image,
      card: best.card, promoFrom: best.promoFrom, promoUntil: best.promoUntil,
      ...(step && { step }),
    };
    // n: the product's place in that search (from 1), so the Worker asks for enough results.
    targets[id][shop] = { q: best.q, pid: best.pid, size, unit, n: best.rank };
  }
}

/** One ingredient per line, like ingredients.json. */
const lines = (map) => Object.entries(map).map(([id, v]) => `  ${JSON.stringify(id)}: ${JSON.stringify(v)}`).join(",\n");
const priced = Object.fromEntries(ingredients.filter((i) => prices[i.id]).map((i) => [i.id, prices[i.id]]));
const seedDate = Object.values(priced).flatMap((s) => [s.colruyt?.date, s.delhaize?.date]).filter(Boolean).sort().at(-1);

fs.writeFileSync(PRICES, `{ "sample": false, "seedDate": "${seedDate}", "prices": {\n${lines(priced)}\n} }\n`);
fs.writeFileSync(TARGETS, `{ "seedDate": "${seedDate}", "colruytPlaceId": ${PLACE_ID}, "targets": {\n${lines(targets)}\n} }\n`);

console.log(`lidl: ${ingredients.filter((i) => prices[i.id]?.lidl).length} ingredients with a leaflet offer`);
for (const shop of ["colruyt", "delhaize"]) {
  const missing = ingredients.filter((i) => !prices[i.id]?.[shop]).map((i) => i.id);
  console.log(`${shop}: ${ingredients.length - missing.length} of ${ingredients.length} priced; without: ${missing.join(" ") || "-"}`);
}
if (problems.length) {
  console.log(problems.join("\n"));
  process.exitCode = 1;
}
