// The app state (persisted in IndexedDB) and the catalog, shared through context.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { kv } from "./db.js";
import { callTask, getCatalog } from "./api.js";
import { forgetIdeas, ideaRequests, mergeIdeas, NO_REQUEST, saveIdeas, usedIds } from "./ideas.js";
import { mergePrices } from "./prices.js";
import { initialState, reducer, restoreState } from "./state.js";

const StoreContext = createContext(null);
const KEY = "state";

const defaultLang = () => (navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en");

const indexById = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

/** The catalog with these AI ideas next to the app's own recipes. */
function withIdeas(data, ideas) {
  const recipes = [...data.library, ...ideas];
  return { ...data, ideas, recipes, recipesById: indexById(recipes) };
}

export function StoreProvider({ children }) {
  const [state, apply] = useReducer(reducer, null, () => initialState(defaultLang()));
  const [ready, setReady] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [catalog, setCatalog] = useState({ status: "loading", data: null });
  const skipSave = useRef(true);
  const unread = useRef(false); // what is saved could not be read: never write over it
  const ideas = useRef({ list: [], writable: false }); // the newest list, also between renders
  const latest = useRef(null); // for answers that arrive later
  latest.current = { state, data: catalog.data };
  const [ideaJob, setIdeaJob] = useState(NO_REQUEST);

  useEffect(() => {
    kv.get(KEY)
      .then((saved) => {
        apply({ type: "load", state: restoreState(saved, defaultLang()) });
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
        ideas.current = { list: data.ideas, writable: data.ideasReadable };
        const byId = indexById(data.ingredients);
        setCatalog({ status: "ok", data: withIdeas({ ...data, byId }, data.ideas) });
      })
      .catch(() => setCatalog({ status: "error", data: null }));
  }, []);

  useEffect(loadCatalog, [loadCatalog]);

  // Fresher prices slide in under the screens: no loading state.
  const applyPrices = useCallback((server) => {
    setCatalog((c) => (c.status === "ok" ? { ...c, data: { ...c.data, prices: mergePrices(c.data.bundled, server) } } : c));
  }, []);

  const showIdeas = useCallback((list) => {
    ideas.current.list = list;
    setCatalog((c) => (c.status === "ok" ? { ...c, data: withIdeas(c.data, list) } : c));
  }, []);

  const keepIdeas = useCallback(
    (list) => {
      showIdeas(list);
      // Without the saved week it is unknown which ideas are in use: then nothing is written.
      if (ideas.current.writable && !unread.current) saveIdeas(list).catch(() => setStorageOk(false));
    },
    [showIdeas]
  );

  const addIdeas = useCallback((fresh) => keepIdeas(mergeIdeas(ideas.current.list, fresh, usedIds(latest.current.state))), [keepIdeas]);

  // Lives here, not on the Cook screen, so a request carries on while the person looks around.
  const [requests] = useState(() =>
    ideaRequests({
      ask: callTask,
      read: () => {
        const { state: now, data } = latest.current;
        return { ...now, code: data && now.session?.code, byId: data?.byId, recipes: [...ideas.current.list, ...(data?.library ?? [])] };
      },
      add: addIdeas,
      onChange: setIdeaJob,
      onRefused: (code) => apply({ type: "revoke", code }),
    })
  );

  // Signed out or another code: an answer still on its way is not for them.
  const code = state.session?.code;
  useEffect(() => () => requests.drop(), [code, requests]);

  const dispatch = useCallback(
    (action) => {
      if (action.type === "reset") {
        requests.drop();
        showIdeas([]);
        forgetIdeas()
          .then(() => (ideas.current.writable = true))
          .catch(() => {});
      }
      apply(action);
    },
    [requests, showIdeas]
  );

  const removeIdea = useCallback(
    (id) => {
      keepIdeas(ideas.current.list.filter((r) => r.id !== id));
      apply({ type: "recipe/forget", id });
    },
    [keepIdeas]
  );

  const value = useMemo(
    () => ({ state, dispatch, ready, storageOk, catalog, loadCatalog, applyPrices, ideaJob, askIdeas: requests.start, ideasTold: requests.told, addIdeas, removeIdea }),
    [state, dispatch, ready, storageOk, catalog, loadCatalog, applyPrices, ideaJob, requests, addIdeas, removeIdea]
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
export const useCatalog = () => useContext(StoreContext).catalog.data;
