import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { demoState } from "./api.js";
import { cheapestMix, SHOPS } from "./basket.js";
import { syncPrices } from "./catalogSync.js";
import { isAllowed } from "./match.js";
import { isoDate, mergeList, planNeeds } from "./plan.js";
import { checkSession } from "./session.js";
import { useCatalog, useStore } from "./store.jsx";

export const today = () => isoDate(new Date());

const subscribeOnline = (notify) => {
  addEventListener("online", notify);
  addEventListener("offline", notify);
  return () => {
    removeEventListener("online", notify);
    removeEventListener("offline", notify);
  };
};

export function useOnline() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  return online && demoState() !== "offline";
}

const RECHECK_MS = 5 * 60 * 1000;

/** Checks the session in the background: at start, back online, and on return to the tab. */
export function useSessionCheck() {
  const { state, dispatch, ready } = useStore();
  const session = useRef(null);
  session.current = state.session;
  const checkedAt = useRef(0);

  useEffect(() => {
    if (!ready) return;
    const check = () => {
      if (!session.current) return;
      checkedAt.current = Date.now();
      checkSession(session.current, dispatch);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - checkedAt.current >= RECHECK_MS) check();
    };
    check();
    addEventListener("online", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, dispatch]);
}

/** Fresh prices in the background: at start, back online, and on return to the tab. */
export function useCatalogSync() {
  const { state, dispatch, ready, catalog, applyPrices } = useStore();
  const code = ready && catalog.status === "ok" ? state.session?.code : null;

  useEffect(() => {
    if (!code) return;
    let busy = false;
    const sync = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const prices = await syncPrices(code);
        if (prices) applyPrices(prices);
      } catch (error) {
        if (error.code === "bad_code") dispatch({ type: "revoke", code });
      } finally {
        busy = false;
      }
    };
    sync();
    addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [code, dispatch, applyPrices]);
}

/** The plan (without meals that no longer fit the person's rules), the list and its cost. */
export function useShopping() {
  const { state } = useStore();
  const { byId, recipesById, prices } = useCatalog();
  const { plan, profile, fridge, extras, dismissed } = state;

  return useMemo(() => {
    const entries = plan.map((entry, index) => ({ ...entry, index }));
    const safe = entries.filter((e) => recipesById[e.recipeId] && isAllowed(recipesById[e.recipeId], profile, byId));
    const planned = new Set(safe.map((e) => e.recipeId));
    const items = mergeList(planNeeds(safe, recipesById, fridge, profile, byId), extras, dismissed, fridge, planned);
    return {
      meals: safe,
      hiddenMeals: plan.length - safe.length,
      items,
      cost: cheapestMix(items, prices, profile.shops.length ? profile.shops : SHOPS, today()),
    };
  }, [plan, profile, fridge, extras, dismissed, byId, recipesById, prices]);
}
