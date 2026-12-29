import { useEffect, useRef, useState } from "react";
import { Cart } from "../components/art/Cart.jsx";
import { Icon } from "../components/Icon.jsx";
import { Logo } from "../components/Logo.jsx";
import { useI18n } from "../i18n/index.jsx";
import { buildPlan } from "../lib/plan.js";
import { navigate } from "../lib/router.js";
import { useCatalog, useStore } from "../lib/store.jsx";

export function Building() {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const { recipes, byId } = useCatalog();
  const { profile, fridge } = state;
  const [done, setDone] = useState(0);
  const latest = useRef(null);
  latest.current = { recipes, byId, profile, fridge };

  const adults = t("building.adults", { count: profile.adults });
  const who = profile.kids ? t("building.and", { a: adults, b: t("building.kids", { count: profile.kids }) }) : adults;

  const lines = [
    t("building.answers"),
    t("building.portions", { who }),
    t("building.days", { count: profile.days.length }),
    t("building.list"),
  ];

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const beat = calm ? 250 : 800;
    const timers = [1, 2, 3, 4].map((n) => setTimeout(() => setDone(n), n * beat));
    timers.push(
      setTimeout(() => {
        dispatch({ type: "plan", plan: buildPlan({ ...latest.current, today: new Date() }) });
        dispatch({ type: "onboarded" });
        navigate("/fridge", { replace: true });
      }, 5 * beat)
    );
    return () => timers.forEach(clearTimeout);
  }, [dispatch]);

  return (
    <main className="screen building">
      <Logo />
      <h1>{t("building.title")}</h1>
      <Cart />
      <ul className="checklist" aria-live="polite">
        {lines.map((line, i) => (
          <li key={line} className={i < done ? "done" : i === done ? "busy" : ""}>
            <span className="check-dot">{i < done && <Icon name="check" size={14} />}</span>
            {line}
          </li>
        ))}
      </ul>
    </main>
  );
}
