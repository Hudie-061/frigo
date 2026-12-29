import { useState } from "react";
import { SampleBadge } from "../components/Chips.jsx";
import { Icon } from "../components/Icon.jsx";
import { Logo } from "../components/Logo.jsx";
import { Picture } from "../components/Picture.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { EmptyState } from "../components/States.jsx";
import { useI18n } from "../i18n/index.jsx";
import { formatDate, formatMoney } from "../lib/format.js";
import { useShopping } from "../lib/hooks.js";
import { buildPlan, candidates, portionsForEntry } from "../lib/plan.js";
import { useCatalog, useStore } from "../lib/store.jsx";

function CostCard() {
  const { t, lang } = useI18n();
  const { state } = useStore();
  const { cost } = useShopping();
  const budget = state.profile.budget;
  const money = (v) => formatMoney(v, lang);
  const whole = formatMoney(budget, lang, { decimals: 0 });
  const over = cost.total > budget;
  const unknown = cost.count > 0 && !cost.known;

  let line = t("plan.nothing");
  if (unknown) line = t("plan.unknown", { budget: whole });
  else if (cost.count && !cost.complete) line = t("plan.partial", { cost: money(cost.total), budget: whole });
  else if (cost.count) line = over ? t("plan.over", { over: money(cost.total - budget), budget: whole }) : t("plan.left", { left: money(budget - cost.total), budget: whole });

  return (
    <div className="cost-card">
      <div className="section-head">
        <strong>{t("plan.costTitle")}</strong>
      </div>
      {cost.count > 0 && cost.complete && <span className="cost-total">{cost.approx && "≈ "}{money(cost.total)}</span>}
      <span className={over ? "over" : "muted"}>{line}</span>
      {cost.count > 0 && !cost.complete && <span className="muted">{t("plan.partialNote", cost)}</span>}
      <span className={`bar ${over ? "red" : "green"}`}>
        <span style={{ width: `${Math.min(100, (cost.total / budget) * 100)}%` }} />
      </span>
    </div>
  );
}

function SwapSheet({ entry, onClose }) {
  const { t, lang } = useI18n();
  const { state, dispatch } = useStore();
  const { recipes, byId } = useCatalog();
  const options = candidates(recipes, byId, state.profile, state.fridge, entry.slot);

  return (
    <Sheet title={t("plan.swapTitle")} onClose={onClose} className="tall">
      <ul className="card-list">
        {options.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              className={`swap-option ${r.id === entry.recipeId ? "selected" : ""}`}
              onClick={() => {
                if (r.id !== entry.recipeId) dispatch({ type: "plan/swap", index: entry.index, recipeId: r.id });
                onClose();
              }}
            >
              <Picture src={r.photo} emoji={r.art.emoji} tone={r.art.tone} className="thumb small" />
              <span className="row-text">
                <strong>{r.title[lang]}</strong>
                <span className="muted">
                  {t("cook.minutes", { n: r.minutes })}
                  {r.id === entry.recipeId ? ` · ${t("plan.current")}` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function Plan() {
  const { t, lang } = useI18n();
  const { state, dispatch } = useStore();
  const { recipes, recipesById, byId } = useCatalog();
  const { meals, hiddenMeals } = useShopping();
  const [swap, setSwap] = useState(null);

  const rebuild = () => dispatch({ type: "plan", plan: buildPlan({ recipes, byId, profile: state.profile, fridge: state.fridge, today: new Date() }) });

  const days = [...new Set(meals.map((m) => m.date))];
  const canPlan = buildPlan({ recipes, byId, profile: state.profile, fridge: state.fridge, today: new Date() }).length > 0;

  if (!meals.length) {
    return (
      <main className="screen with-nav">
        <header className="page-head">
          <h1>{t("plan.title")}</h1>
        </header>
        <EmptyState emoji="🗓️" title={t("plan.emptyTitle")} text={t(canPlan ? "plan.emptyText" : "plan.emptyNone")}>
          {canPlan ? (
            <button type="button" className="btn primary" onClick={rebuild}>
              {t("plan.build")}
            </button>
          ) : (
            <a className="btn primary" href="#/profile">
              {t("cook.emptyAction")}
            </a>
          )}
        </EmptyState>
      </main>
    );
  }

  return (
    <main className="screen with-nav has-hero">
      <header className="hero">
        <Logo />
        <h1>{t("plan.title")}</h1>
        <span className="muted">
          {t("plan.meals", { count: meals.length })} <SampleBadge of="recipes" />
        </span>
        <CostCard />
      </header>

      <section className="panel">
        {hiddenMeals > 0 && <p className="warning">⚠️ {t("plan.hidden")}</p>}
        {days.map((date) => (
          <div className="plan-day" key={date}>
            <h2 className="plan-date">
              <span aria-hidden="true">{t(`day.${meals.find((m) => m.date === date).day}.abbr`)}</span>
              <strong aria-hidden="true">{formatDate(date, lang, { day: "numeric" })}</strong>
              <span className="sr-only">{formatDate(date, lang, { weekday: "long", day: "numeric", month: "long" })}</span>
            </h2>
            <ul className="plan-meals">
              {meals
                .filter((m) => m.date === date)
                .map((entry) => {
                  const recipe = recipesById[entry.recipeId];
                  const portions = portionsForEntry(state.plan, entry.index, state.profile);
                  const source = entry.leftover && [...state.plan.slice(0, entry.index)].reverse().find((e) => e.slot === "dinner" && e.recipeId === entry.recipeId);
                  return (
                    <li key={entry.slot} className="meal">
                      <a href={`#/cook/${recipe.id}?p=${portions}`} className="meal-link">
                        <Picture src={recipe.photo} emoji={recipe.art.emoji} tone={recipe.art.tone} className="thumb" />
                        <span className="row-text">
                          <span className="slot">{t(`plan.${entry.slot}`)}</span>
                          <strong>{recipe.title[lang]}</strong>
                          <span className="muted">
                            {source ? t("plan.leftovers", { day: t(`day.${source.day}.long`) }) : `${t("cook.minutes", { n: recipe.minutes })} · ${t("plan.portions", { count: portions })}`}
                          </span>
                        </span>
                      </a>
                      {!entry.leftover && (
                        <button type="button" className="round-btn" onClick={() => setSwap(entry)} aria-label={t("plan.swapMeal", { name: recipe.title[lang] })}>
                          <Icon name="swap" size={18} />
                        </button>
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        <a className="btn primary" href="#/list">
          {t("plan.groceries")}
        </a>
        <button type="button" className="btn ghost" onClick={rebuild}>
          {t("plan.rebuild")}
        </button>
      </section>

      {swap && <SwapSheet entry={swap} onClose={() => setSwap(null)} />}
    </main>
  );
}
