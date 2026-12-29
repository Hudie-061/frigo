// The app state (persisted in IndexedDB) and the catalog, shared through context.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { kv } from "./db.js";
import { getCatalog } from "./api.js";
import { mergePrices } from "./prices.js";
import { initialState, reducer, restoreState } from "./state.js";

const StoreContext = createContext(null);
const KEY = "state";

const defaultLang = () => (navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en");

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, () => initialState(defaultLang()));
  const [ready, setReady] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [catalog, setCatalog] = useState({ status: "loading", data: null });
  const skipSave = useRef(true);
  const unread = useRef(false); // what is saved could not be read: never write over it

  useEffect(() => {
    kv.get(KEY)
      .then((saved) => {
        dispatch({ type: "load", state: restoreState(saved, defaultLang()) });
        // Asks the phone not to clear this app's data when space runs low. It may say no.
        navigator.storage?.persist?.().catch(() => {});
      })
      .catch(() => {
        unread.current = true;
        setStorageOk(false);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready || unread.current) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    kv.set(KEY, state).catch(() => setStorageOk(false));
  }, [state, ready]);

  const loadCatalog = useCallback(() => {
    setCatalog({ status: "loading", data: null });
    getCatalog()
      .then((data) => {
        const byId = Object.fromEntries(data.ingredients.map((i) => [i.id, i]));
        const recipesById = Object.fromEntries(data.recipes.map((r) => [r.id, r]));
        setCatalog({ status: "ok", data: { ...data, byId, recipesById } });
      })
      .catch(() => setCatalog({ status: "error", data: null }));
  }, []);

  useEffect(loadCatalog, [loadCatalog]);

  // Fresher prices slide in under the screens: no loading state.
  const applyPrices = useCallback((server) => {
    setCatalog((c) => (c.status === "ok" ? { ...c, data: { ...c.data, prices: mergePrices(c.data.bundled, server) } } : c));
  }, []);

  const value = useMemo(
    () => ({ state, dispatch, ready, storageOk, catalog, loadCatalog, applyPrices }),
    [state, ready, storageOk, catalog, loadCatalog, applyPrices]
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
export const useCatalog = () => useContext(StoreContext).catalog.data;
