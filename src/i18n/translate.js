import en from "./en.js";
import fr from "./fr.js";

export const DICTIONARIES = { en, fr };

const rules = { en: new Intl.PluralRules("en"), fr: new Intl.PluralRules("fr") };

/** t("fridge.count", { count: 2 }) picks the plural form and fills {placeholders}. */
export function translate(lang, key, vars = {}) {
  let value = key.split(".").reduce((node, part) => node?.[part], DICTIONARIES[lang]);
  if (value && typeof value === "object" && "other" in value) {
    value = value[rules[lang].select(vars.count) === "one" ? "one" : "other"];
  }
  if (typeof value !== "string") return key;
  return value.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? vars[name] : all));
}
