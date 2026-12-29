import { useEffect, useRef } from "react";
import { BottomNav } from "./components/BottomNav.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { ErrorState, LoadingState, OfflineBanner } from "./components/States.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { I18nProvider, useI18n } from "./i18n/index.jsx";
import { useCatalogSync, useOnline, useSessionCheck } from "./lib/hooks.js";
import { navigate, useRoute } from "./lib/router.js";
import { StoreProvider, useStore } from "./lib/store.jsx";
import { Access } from "./screens/Access.jsx";
import { AskInStore } from "./screens/AskInStore.jsx";
import { Building } from "./screens/Building.jsx";
import { Cook } from "./screens/Cook.jsx";
import { EditStep } from "./screens/EditStep.jsx";
import { Fridge } from "./screens/Fridge.jsx";
import { List } from "./screens/List.jsx";
import { Onboarding } from "./screens/onboarding/Onboarding.jsx";
import { Plan } from "./screens/Plan.jsx";
import { ProductSheet } from "./screens/ProductSheet.jsx";
import { Profile } from "./screens/Profile.jsx";
import { Recipe } from "./screens/Recipe.jsx";

const TABS = ["fridge", "cook", "plan", "list", "profile"];

/** Where this person belongs: signed out, still onboarding, or in the app. */
function redirectFor(state, page) {
  if (!state.session) return page === "access" ? null : "/access";
  if (!state.onboarded) return page === "onboarding" || page === "building" ? null : "/onboarding/household";
  return TABS.includes(page) || page === "edit" ? null : "/fridge";
}

function Screen({ route }) {
  const [page = "", id] = route.parts;
  switch (page) {
    case "access":
      return <Access />;
    case "onboarding":
      return <Onboarding stepId={id} />;
    case "building":
      return <Building />;
    case "edit":
      return <EditStep key={id} stepId={id} />;
    case "cook":
      return id ? <Recipe key={id} recipeId={id} route={route} /> : <Cook />;
    case "plan":
      return <Plan />;
    case "list":
      return <List route={route} />;
    case "profile":
      return <Profile />;
    default:
      return <Fridge />;
  }
}

function Shell() {
  const { t } = useI18n();
  const { state, ready, storageOk, catalog, loadCatalog } = useStore();
  const online = useOnline();
  useSessionCheck();
  useCatalogSync();
  const route = useRoute();
  const page = route.parts[0] || "";
  const target = ready ? redirectFor(state, page) : null;

  useEffect(() => {
    if (target) navigate(target, { replace: true });
  }, [target]);

  // A new screen starts at the top; going back keeps the browser-restored position.
  const path = route.parts.join("/");
  const lastDepth = useRef(0);
  useEffect(() => {
    const depth = history.state?.depth ?? 0;
    if (depth >= lastDepth.current) window.scrollTo(0, 0);
    lastDepth.current = depth;
  }, [path]);

  if (catalog.status === "error") return <ErrorState onRetry={loadCatalog} />;
  if (!ready || catalog.status === "loading" || target) return <LoadingState />;

  return (
    <>
      {!online && <OfflineBanner />}
      {!storageOk && <p className="banner">{t("states.storageOff")}</p>}
      <Screen route={route} />
      {TABS.includes(page) && <BottomNav active={page} />}
      {route.query.item && <ProductSheet id={route.query.item} route={route} />}
      {route.query.item && route.query.ask && <AskInStore id={route.query.item} route={route} />}
    </>
  );
}

function Localised() {
  const { state } = useStore();
  return (
    <I18nProvider lang={state.lang}>
      <ErrorBoundary fallback={(reload) => <ErrorState onRetry={reload} />}>
        <ToastProvider>
          <div className="app">
            <Shell />
          </div>
        </ToastProvider>
      </ErrorBoundary>
    </I18nProvider>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Localised />
    </StoreProvider>
  );
}
