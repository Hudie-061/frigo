import { createContext, useContext, useEffect, useMemo } from "react";
import { translate } from "./translate.js";
import { capitalize } from "../lib/french.js";

const I18nContext = createContext(null);

export function I18nProvider({ lang, children }) {
  const value = useMemo(
    () => ({
      lang,
      t: (key, vars) => translate(lang, key, vars),
      /** Ingredient name in the interface language. */
      nameOf: (ingredient) => (lang === "fr" ? capitalize(ingredient.fr) : ingredient.en),
    }),
    [lang]
  );
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
