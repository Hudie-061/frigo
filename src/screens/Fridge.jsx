import { useRef, useState } from "react";
import { CategoryFilter, FoodPicker } from "../components/FoodPicker.jsx";
import { Icon } from "../components/Icon.jsx";
import { Logo } from "../components/Logo.jsx";
import { SearchField } from "../components/SearchField.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { EmptyState } from "../components/States.jsx";
import { Tile } from "../components/Tile.jsx";
import { useI18n } from "../i18n/index.jsx";
import { formatMoney } from "../lib/format.js";
import { capitalize } from "../lib/french.js";
import { useShopping } from "../lib/hooks.js";
import { allergenHits, swapRule } from "../lib/match.js";
import { navigate } from "../lib/router.js";
import { matchesSearch } from "../lib/search.js";
import { useCatalog, useStore } from "../lib/store.jsx";

// Recipes list these honestly, so someone who never marks them would see them as missing everywhere.
const BASICS = ["salt", "black-pepper", "olive-oil", "vinegar", "sugar", "flour"];

function Basics({ onDone }) {
  const { t, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const { byId } = useCatalog();
  const [tapped, setTapped] = useState([]);
  const canUse = swapRule(state.profile, byId);
  // Tapped chips stay, so nothing moves under the finger.
  const chips = BASICS.filter((id) => byId[id] && canUse(id) && (!state.fridge[id] || tapped.includes(id)));

  if (state.basicsAsked || !Object.keys(state.fridge).length || !chips.length) return null;

  function answer(ids) {
    if (ids.length) dispatch({ type: "fridge/add", ids });
    dispatch({ type: "basics/asked" });
    onDone();
  }

  return (
    <section className="basics" aria-labelledby="basics-title">
      <h3 id="basics-title">{t("fridge.basicsTitle")}</h3>
      <p className="muted">{t("fridge.basicsText")}</p>
      <div className="basics-chips">
        {chips.map((id) => (
          <button
            key={id}
            type="button"
            className="choice-chip"
            aria-pressed={Boolean(state.fridge[id])}
            onClick={() => {
              setTapped((list) => [...list, id]);
              dispatch({ type: "fridge/toggle", id });
            }}
          >
            <span aria-hidden="true">{byId[id].emoji}</span> {nameOf(byId[id])}
          </button>
        ))}
      </div>
      <div className="basics-actions">
        <button type="button" className="btn small outline" onClick={() => answer(chips)}>
          {t("fridge.basicsAll")}
        </button>
        <button type="button" className="btn small ghost" onClick={() => answer([])}>
          {t("fridge.basicsLater")}
        </button>
      </div>
    </section>
  );
}

function greetingKey(hour) {
  if (hour < 12) return "fridge.morning";
  return hour < 18 ? "fridge.afternoon" : "fridge.evening";
}

function Summary() {
  const { t, lang } = useI18n();
  const { state } = useStore();
  const { items, meals, cost } = useShopping();
  const budget = state.profile.budget;
  const done = items.filter((i) => state.ticked[i.id]).length;
  const values = {
    cost: formatMoney(cost.total, lang),
    budget: formatMoney(budget, lang, { decimals: 0 }),
  };

  // Nothing known is not zero.
  const planKey = cost.complete ? "fridge.planCost" : cost.known ? "fridge.planAtLeast" : "fridge.planUnknown";

  return (
    <div className="summary">
      <a className="summary-card" href="#/list">
        <strong>{t("fridge.listCard")}</strong>
        <span className="muted">{t("fridge.listCount", { count: items.length })} ›</span>
        <span className="bar brown">
          <span style={{ width: `${items.length ? Math.max(6, (done / items.length) * 100) : 0}%` }} />
        </span>
      </a>
      <a className="summary-card" href="#/plan">
        <strong>{t("fridge.planCard")}</strong>
        <span className="muted">{meals.length ? t(planKey, values) : t("fridge.planEmpty")}</span>
        <span className={`bar ${cost.total > budget ? "red" : "green"}`}>
          <span style={{ width: `${meals.length ? Math.min(100, (cost.total / budget) * 100) : 0}%` }} />
        </span>
      </a>
    </div>
  );
}

function ItemSheet({ ingredient, onClose }) {
  const { t, lang, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const soon = state.fridge[ingredient.id]?.soon;
  const warnings = allergenHits(ingredient, state.profile);

  return (
    <Sheet title={nameOf(ingredient)} onClose={onClose}>
      <div className="item-hero">
        <span aria-hidden="true">{ingredient.emoji}</span>
        {lang !== "fr" && <span className="muted">{capitalize(ingredient.fr)}</span>}
      </div>
      {warnings.length > 0 && <p className="warning">⚠️ {t("product.warning", { list: warnings.map((a) => t(`allergen.${a}`)).join(", ") })}</p>}
      <button type="button" className={`btn outline ${soon ? "selected" : ""}`} aria-pressed={Boolean(soon)} onClick={() => dispatch({ type: "fridge/soon", id: ingredient.id })}>
        ⏳ {t(soon ? "fridge.soonOn" : "fridge.soonOff")}
      </button>
      <p className="muted center">{t("fridge.soonHint")}</p>
      <button
        type="button"
        className="btn danger"
        onClick={() => {
          dispatch({ type: "fridge/remove", ids: [ingredient.id] });
          onClose();
        }}
      >
        <Icon name="trash" size={18} /> {t("fridge.removeItem")}
      </button>
    </Sheet>
  );
}

export function Fridge() {
  const { t, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const { ingredients, byId } = useCatalog();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const heading = useRef(null);

  // Catalog order keeps the grid stable; "use soon" goes first.
  const owned = ingredients.filter((i) => state.fridge[i.id]).sort((a, b) => Boolean(state.fridge[b.id].soon) - Boolean(state.fridge[a.id].soon));
  const shown = owned.filter((i) => (category === "all" || i.category === category) && matchesSearch(i, query));

  return (
    <main className="screen with-nav has-hero">
      <header className="hero">
        <Logo />
        <h1>{t(greetingKey(new Date().getHours()), { name: state.session.name })}</h1>
        <Summary />
      </header>

      <section className="panel">
        <div className="section-head">
          <div>
            <h2 ref={heading} tabIndex={-1}>
              {t("fridge.title")}
            </h2>
            <span className="muted">{t("fridge.count", { count: owned.length })}</span>
          </div>
          <button type="button" className="btn small outline" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> {t("fridge.add")}
          </button>
        </div>

        <Basics onDone={() => heading.current?.focus()} />

        {owned.length === 0 ? (
          <EmptyState emoji="🧊" title={t("fridge.emptyTitle")} text={t("fridge.emptyText")}>
            <button type="button" className="btn primary" onClick={() => setAdding(true)}>
              {t("fridge.add")}
            </button>
          </EmptyState>
        ) : (
          <>
            <SearchField value={query} onChange={setQuery} placeholder={t("fridge.search")} />
            <CategoryFilter value={category} onChange={setCategory} />
            {shown.length === 0 && <p className="muted">{query ? t("states.noSearch", { query }) : t("fridge.emptyCategory")}</p>}
            <div className="tile-grid">
              {shown.map((i) => (
                <Tile
                  key={i.id}
                  emoji={i.emoji}
                  label={nameOf(i)}
                  pressable={false}
                  badge={state.fridge[i.id].soon ? t("fridge.soon") : null}
                  onClick={() => setOpenId(i.id)}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {owned.length > 0 && (
        <div className="dock">
          <button type="button" className="btn primary" onClick={() => navigate("/cook")}>
            {t("fridge.cookWith")}
          </button>
        </div>
      )}

      {adding && (
        <Sheet title={t("fridge.addTitle")} onClose={() => setAdding(false)} className="tall">
          <FoodPicker ingredients={ingredients} selected={state.fridge} onToggle={(id) => dispatch({ type: "fridge/toggle", id })} />
          <div className="sheet-foot">
            <button type="button" className="btn primary" onClick={() => setAdding(false)}>
              {t("fridge.addDone", { count: Object.keys(state.fridge).length })}
            </button>
          </div>
        </Sheet>
      )}
      {openId && state.fridge[openId] && <ItemSheet ingredient={byId[openId]} onClose={() => setOpenId(null)} />}
    </main>
  );
}
