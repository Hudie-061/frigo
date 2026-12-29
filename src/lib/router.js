// Hash routing: #/cook/carbonara?item=butter&ask=1
// Overlays live in the query, so the phone's back button closes them.
import { useSyncExternalStore } from "react";

// Each history entry remembers how deep inside the app it is, so back() never leaves the app.
let depth = 0;

if (typeof window !== "undefined") {
  const remember = () => {
    if (history.state?.depth === undefined) history.replaceState({ depth: depth + 1 }, "");
    depth = history.state.depth;
  };
  if (history.state?.depth === undefined) history.replaceState({ depth: 0 }, "");
  depth = history.state.depth;
  window.addEventListener("hashchange", remember);
}

const subscribe = (notify) => {
  addEventListener("hashchange", notify);
  return () => removeEventListener("hashchange", notify);
};

export function parseRoute(hash) {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  return { parts: path.split("/").filter(Boolean), query: Object.fromEntries(new URLSearchParams(query)) };
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parseRoute(hash);
}

export function navigate(to, { replace = false } = {}) {
  const hash = `#${to}`;
  if (location.hash === hash) return;
  if (replace) {
    history.replaceState({ depth }, "", hash);
    dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    location.hash = hash;
  }
}

/** Go back if we came from inside the app, otherwise to the fallback. */
export function back(fallback = "/fridge") {
  if (history.state?.depth > 0) history.back();
  else navigate(fallback, { replace: true });
}

/** The current path with some query keys changed (null removes a key). */
export function withQuery(route, patch) {
  const query = new URLSearchParams(route.query);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) query.delete(key);
    else query.set(key, value);
  }
  const text = query.toString();
  return `/${route.parts.join("/")}${text ? `?${text}` : ""}`;
}
