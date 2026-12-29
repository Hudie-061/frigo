// Turns what the two shops returned into offers of the shared contract (catalog/README.md).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUNDS } from "./queries.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const UNITS = { kg: ["g", 1000], g: ["g", 1], gr: ["g", 1], l: ["ml", 1000], cl: ["ml", 10], ml: ["ml", 1], pc: ["pc", 1], pcs: ["pc", 1] };

/** "6 x 1 l", "2,5kg", "+/- 150 gr", "12pc" -> { size, unit }, or null. */
export function parseSize(text) {
  const clean = String(text ?? "").toLowerCase().replace(/\+\/-|±/g, "").replace(/,/g, ".").trim();
  const m = clean.match(/^(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|gr|g|cl|ml|l|pcs|pc)\.?$/);
  if (!m) return null;
  const [unit, factor] = UNITS[m[3]];
  const size = Math.round(Number(m[1] ?? 1) * Number(m[2]) * factor * 100) / 100;
  return size > 0 ? { size, unit } : null;
}

/** The shop's own unit price as { value, unit } with unit g (per kg), ml (per l) or pc. */
export function parseUnitPrice(value, measure) {
  let text = String(value ?? "").replace(",", ".");
  if (measure) text = `${text}/${measure}`;
  const m = text.match(/^([\d.]+)\s*\/\s*(kg|l|s|st|pc|piece)$/i);
  if (!m || !(Number(m[1]) > 0)) return null;
  const per = m[2].toLowerCase();
  return { value: Number(m[1]), unit: per === "kg" ? "g" : per === "l" ? "ml" : "pc" };
}

/** true / false, or null when the two cannot be compared (no unit price, or another dimension). */
export function unitPriceAgrees(price, size, unit, up) {
  if (!up || up.unit !== unit) return null;
  const own = (price / size) * (unit === "pc" ? 1 : 1000);
  // The shop rounds its unit price to cents.
  return Math.abs(own - up.value) <= Math.max(0.03 * up.value, 0.005) + 1e-9;
}

const cents = (n) => Math.round(n * 100) / 100;
const https = (u) => (typeof u === "string" && u.startsWith("https://") ? u : null);

export function pidOf(shop, item) {
  if (shop === "delhaize") return item.productId ?? null;
  return String(item.url ?? "").match(/\/(\d+)\/?$/)?.[1] ?? null;
}

function colruytSize(item) {
  const up = parseUnitPrice(item.unitPrice);
  const isUnitPrice = up && Math.abs(up.value - item.price) < 0.005;
  // Sold by weight: the price is the price per kg, whatever "±500g" or "3pc" the label adds.
  // step: the usual weight of one pack in g, or the pieces in it.
  if (isUnitPrice && up.unit === "g" && /±|pc/.test(item.unit ?? "")) {
    const pack = parseSize(item.unit);
    return { size: 1000, unit: "g", ...(pack?.unit === "pc" ? { pieces: pack.size } : { step: pack?.size ?? 1 }) };
  }
  if (item.unit) return parseSize(item.unit);
  // No pack size: sold loose by weight or by the piece, at the unit price itself.
  if (!isUnitPrice) return null;
  return up.unit === "pc" ? { size: 1, unit: "pc" } : { size: 1000, unit: up.unit, ...(up.unit === "g" && { step: 1 }) };
}

function displayName(shop, item) {
  const name = String(item.name ?? "").split("|").map((p) => p.trim()).filter(Boolean).join(", ");
  if (shop === "colruyt" || !item.brand || name.toLowerCase().includes(item.brand.toLowerCase())) return name;
  return `${item.brand} ${name}`;
}

/** One saved result in a common shape. size is null when the shop's data does not give it. */
export function candidate(shop, item) {
  const parsed = shop === "colruyt" ? colruytSize(item) : parseSize(item.packSize);
  const up = shop === "colruyt" ? parseUnitPrice(item.unitPrice) : parseUnitPrice(item.unitPrice, item.unitOfMeasure);
  const open = item.promotions?.find((p) => !p.memberOnly && p.endDate);
  const member = item.promotions?.find((p) => p.memberOnly && p.endDate);
  return {
    shop,
    pid: pidOf(shop, item),
    price: typeof item.price === "number" && item.price > 0 ? cents(item.price) : null,
    size: parsed?.size ?? null,
    unit: parsed?.unit ?? null,
    step: parsed?.step ?? null,
    pieces: parsed?.pieces ?? null,
    unitPrice: up,
    raw: shop === "colruyt" ? (item.unit ?? "") : (item.packSize ?? ""),
    name: displayName(shop, item),
    brand: item.brand ?? "",
    category: item.category ?? "",
    date: String(item.scrapedAt ?? "").slice(0, 10),
    url: https(item.url),
    image: https(shop === "colruyt" ? item.imageUrl : item.image),
    // Only a card price lower than the price anyone pays. Colruyt's promotionPrice is not reliable.
    card:
      shop === "delhaize" && item.memberPrice > 0 && item.memberPrice < item.price
        ? { price: cents(item.memberPrice), until: member?.endDate ?? null }
        : null,
    // A discount open to everyone ends, and the price with it.
    promoFrom: shop === "delhaize" && item.wasPrice && open ? (open.startDate ?? null) : null,
    promoUntil: shop === "delhaize" && item.wasPrice && open ? open.endDate : null,
    openDiscount: shop === "delhaize" && Boolean(item.wasPrice),
    inStock: item.inStock !== false,
  };
}

/** Every saved hit: { ...candidate, q, rank, ids, source }. Probe data is reused for Delhaize only
 *  (the probe asked Colruyt for a shop outside Brussels). */
export function readHits(dataDir = path.join(HERE, "data"), probeFile = path.join(HERE, "..", "probe", "prices", "data", "delhaize.json")) {
  const idsByKey = new Map(Object.values(ROUNDS).flat().map((r) => [r.key, r]));
  const records = [];
  for (const name of fs.readdirSync(dataDir).sort()) {
    if (name.endsWith(".json") && name !== "account.json" && !name.includes("pidtest")) {
      records.push(JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8")));
    }
  }
  if (fs.existsSync(probeFile)) records.push({ ...JSON.parse(fs.readFileSync(probeFile, "utf8")), key: "probe" });
  const hits = [];
  for (const record of records) {
    const run = idsByKey.get(record.key);
    const rank = {};
    for (const item of record.items ?? []) {
      const q = record.shop === "colruyt" ? record.input.searchQuery : item.query;
      rank[q] = (rank[q] ?? 0) + 1;
      const ids = record.shop === "colruyt" ? record.ids : run ? [run.ids[run.terms.indexOf(q)]].filter(Boolean) : [];
      hits.push({ ...candidate(record.shop, item), q, rank: rank[q], ids, source: record.key });
    }
  }
  return hits;
}
