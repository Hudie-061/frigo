// Locale-aware money, dates and amounts.
// en-IE: euro amounts and decimals written the English way.
const LOCALES = { en: "en-IE", fr: "fr-BE" };

export function formatMoney(value, lang, { decimals = 2 } = {}) {
  return new Intl.NumberFormat(LOCALES[lang], {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatNumber(value, lang) {
  return new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: 2 }).format(value);
}

/** "2026-12-28" -> "28 Dec" / "28 déc." */
export function formatDate(iso, lang, options = { day: "numeric", month: "short" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALES[lang], options).format(new Date(y, m - 1, d));
}

/** Units: g, ml, pc (bare number), clove, tbsp, tsp. `t` translates the spoon and clove words. */
export function formatAmount(qty, unit, lang, t) {
  const n = (v) => formatNumber(v, lang);
  if (unit === "g") return qty >= 1000 ? `${n(qty / 1000)} kg` : `${n(qty)} g`;
  if (unit === "ml") return qty >= 1000 ? `${n(qty / 1000)} l` : `${n(qty)} ml`;
  if (unit === "pc") return n(qty);
  return `${n(qty)} ${t(`unit.${unit}`, { count: qty })}`;
}

export const formatAmounts = (amounts, lang, t) =>
  amounts.map((a) => formatAmount(a.qty, a.unit, lang, t)).join(" + ");
