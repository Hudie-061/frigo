// npm run targets: writes the list of what the Worker refreshes into worker.js, between the
// targets:start and targets:end marks. Run it after catalog/targets.json changes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const WORKER = join(import.meta.dirname, "worker.js");
const BLOCK = /\/\* targets:start \*\/[\s\S]*?\/\* targets:end \*\//;

// Shelf prices here move slowly: these goods are refreshed half as often.
const SLOW_AISLES = ["grocery", "sauces", "canned", "spices"];

const valid = (t) => Boolean(t) && typeof t.q === "string" && t.q && String(t.pid ?? "") && t.size > 0 && ["g", "ml", "pc"].includes(t.unit);

/** The marked block for these files. Entries that can't be refreshed are reported in `skipped`. */
export function targetsBlock({ targets, ingredients, prices }, skipped = []) {
  const french = Object.fromEntries(ingredients.map((i) => [i.id, i.fr]));
  const slow = new Set(ingredients.filter((i) => SLOW_AISLES.includes(i.aisle)).map((i) => i.id));
  const lines = [];
  for (const [id, entry] of Object.entries(targets.targets)) {
    if (!french[id]) {
      skipped.push(`${id}: not in ingredients.json`);
      continue;
    }
    const item = { fr: french[id] };
    for (const shop of ["colruyt", "delhaize"]) {
      const t = entry[shop];
      if (!t) continue;
      if (!valid(t)) {
        skipped.push(`${id}.${shop}: needs q, pid, size and unit`);
        continue;
      }
      // The price already in the app: a first refresh far from it is not believed.
      const known = prices?.prices?.[id]?.[shop]?.price;
      item[shop] = [t.q, String(t.pid), t.size, t.unit, known > 0 ? known : 0];
      // Optional "n": the product's place in the search results, so the query is asked that deep.
      if (Number.isInteger(t.n) && t.n > 0) item[shop].push(t.n);
    }
    if (entry.lidl) item.lidl = 1;
    if (Object.keys(item).length > 1 && slow.has(id)) item.slow = 1;
    if (Object.keys(item).length > 1) lines.push(`${JSON.stringify(id)}:${JSON.stringify(item)}`);
  }
  const head = `{"seedDate":${JSON.stringify(targets.seedDate)},"placeId":${Number(targets.colruytPlaceId)},"items":{`;
  const body = lines.length ? `\n${lines.join(",\n")}\n` : "";
  return `/* targets:start */\nconst TARGETS = ${head}${body}}};\n/* targets:end */`;
}

export function readSources(root = ROOT) {
  const json = (path) => JSON.parse(readFileSync(join(root, path), "utf8").replace(/^\uFEFF/, ""));
  return { targets: json("catalog/targets.json"), ingredients: json("src/data/ingredients.json"), prices: json("src/data/prices.json") };
}

export const currentBlock = () => readFileSync(WORKER, "utf8").replace(/\r\n/g, "\n").match(BLOCK)?.[0];

if (import.meta.main) {
  const skipped = [];
  const block = targetsBlock(readSources(), skipped);
  const code = readFileSync(WORKER, "utf8");
  if (!BLOCK.test(code)) throw new Error("worker.js has no targets block");
  writeFileSync(WORKER, code.replace(BLOCK, () => block));
  for (const line of skipped) console.log(`Skipped ${line}`);
  console.log(`worker.js: ${block.split("\n").filter((line) => line.startsWith('"')).length} products, ${Math.round(Buffer.byteLength(block) / 1024)} KB of targets.`);
}
