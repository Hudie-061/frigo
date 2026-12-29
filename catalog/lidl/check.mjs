// node catalog/lidl/check.mjs — checks offers.json against the contract in catalog/README.md
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const offers = JSON.parse(read("./offers.json"));
const readme = read("../README.md");

const ids = new Set(JSON.parse(read("../../src/data/ingredients.json")).map((i) => i.id));
const extra = readme.slice(readme.indexOf("## Новые 50 id")).split("\n").slice(1).join(" ");
for (const id of extra.split(/\s+/).filter(Boolean)) ids.add(id);

const windows = {
  "fr-folder-28-12-02-01": ["2026-12-28", "2027-01-02"],
  "fr-folder-04-01-09-01": ["2027-01-04", "2027-01-12"], // pages 12-19 run Wed 06/01 - Tue 12/01
};

const errors = [];
const seen = new Set();
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);

offers.forEach((row, n) => {
  const bad = (msg) => errors.push(`row ${n} (${row.id}, p${row.page}): ${msg}`);
  const o = row.offer;
  const w = windows[row.leaflet];
  if (!w) return bad("unknown leaflet");
  if (!ids.has(row.id)) bad("unknown id");
  if (!Number.isInteger(row.page) || row.page < 1) bad("bad page");
  const keys = "price,size,unit,date,name,url,image,card,promoFrom,promoUntil";
  if (Object.keys(o).join() !== keys) bad("offer keys differ from contract");
  if (!(o.price > 0)) bad("price must be > 0");
  if (!(o.size > 0)) bad("size must be > 0");
  if (!["g", "ml", "pc"].includes(o.unit)) bad("bad unit");
  if (o.date !== "2026-12-29") bad("bad date");
  if (!o.name) bad("no name");
  if (o.url !== `https://folder-fr.lidl.be/${row.leaflet}/page/${row.page}`) bad("bad url");
  if (o.image !== null) bad("image must be null");
  if (!isDay(o.promoFrom) || !isDay(o.promoUntil) || o.promoFrom > o.promoUntil) bad("bad promo dates");
  if (o.promoFrom < w[0] || o.promoUntil > w[1]) bad("promo outside leaflet dates");
  if (o.card !== null && !(o.card.price > 0 && o.card.price < o.price && o.card.until === o.promoUntil)) bad("bad card");
  if (typeof row.note !== "string") bad("note missing");

  if (row.printedUnitPrice !== null) {
    const m = /^(\d+,\d{2}) EUR\/(kg|l)$/.exec(row.printedUnitPrice);
    if (!m) bad("bad printedUnitPrice");
    else {
      if ((m[2] === "kg") !== (o.unit === "g")) bad("unit price kind does not match unit");
      const printed = Number(m[1].replace(",", "."));
      const fits = [o.price, o.card?.price].some((p) => p && Math.abs((p / o.size) * 1000 - printed) / printed <= 0.03);
      if (!fits) bad(`price/size does not agree with ${row.printedUnitPrice}`);
    }
  }

  const key = [row.leaflet, row.id, o.name].join("|");
  if (seen.has(key)) bad("duplicate row");
  seen.add(key);
});

for (const slug of Object.keys(windows)) {
  const rows = offers.filter((r) => r.leaflet === slug);
  console.log(`${slug}: ${rows.length} rows, ${rows.filter((r) => r.offer.card).length} with card price`);
}
console.log(`${offers.length} rows, ${ids.size} ids known`);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("OK");
