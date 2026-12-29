import { useState } from "react";
import { BestPrice } from "../components/BestPrice.jsx";
import { AiTag } from "../components/Chips.jsx";
import { Icon } from "../components/Icon.jsx";
import { Picture } from "../components/Picture.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { EmptyState } from "../components/States.jsx";
import { Stepper } from "../components/Stepper.jsx";
import { useToast } from "../components/Toast.jsx";
import { useI18n } from "../i18n/index.jsx";
import { cheapestMix, SHOPS } from "../lib/basket.js";
import { formatAmount, formatMoney } from "../lib/format.js";
import { capitalize } from "../lib/french.js";
import { today } from "../lib/hooks.js";
import { dietTags, isAllowed, matchRecipe, portionsFor, scaleQty, swapRule } from "../lib/match.js";
import { back, navigate, withQuery } from "../lib/router.js";
import { useCatalog, useStore } from "../lib/store.jsx";

/** ids: the products really in the fridge that this recipe uses, each once. */
function CookedSheet({ ids: products, onClose }) {
  const { t, nameOf } = useI18n();
  const { dispatch } = useStore();
  const { byId } = useCatalog();
  const toast = useToast();
  // Fresh food and meat are usually finished; pantry and dairy usually are not.
  const [used, setUsed] = useState(() => products.filter((id) => ["fresh", "meat"].includes(byId[id].category)));

  function finish(ids) {
    if (ids.length) dispatch({ type: "fridge/remove", ids });
    toast(t("recipe.cookedToast"));
    onClose();
  }

  return (
    <Sheet title={t("recipe.cookedTitle")} onClose={onClose}>
      <p className="muted">{t("recipe.cookedText")}</p>
      <ul className="rows">
        {products.map((id) => (
          <li key={id}>
            <label className="check-row">
              <input type="checkbox" checked={used.includes(id)} onChange={() => setUsed((u) => (u.includes(id) ? u.filter((x) => x !== id) : [...u, id]))} />
              <span aria-hidden="true">{byId[id].emoji}</span>
              <span>{nameOf(byId[id])}</span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className="btn primary" disabled={!used.length} onClick={() => finish(used)}>
        {t("recipe.cookedRemove", { count: used.length })}
      </button>
      <button type="button" className="btn ghost" onClick={() => finish([])}>
        {t("recipe.cookedKeep")}
      </button>
    </Sheet>
  );
}

export function Recipe({ recipeId, route }) {
  const { t, lang, nameOf } = useI18n();
  const { state, dispatch, removeIdea } = useStore();
  const { recipesById, byId, prices } = useCatalog();
  const toast = useToast();
  const recipe = recipesById[recipeId];
  const [portions, setPortions] = useState(() => Math.min(20, Number(route.query.p) || portionsFor(state.profile)));
  const [cooked, setCooked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const blocked = recipe && !isAllowed(recipe, state.profile, byId);
  if (!recipe || blocked) {
    return (
      <main className="screen with-nav centered">
        <EmptyState emoji={blocked ? "🛡️" : "🔎"} title={t(blocked ? "recipe.blockedTitle" : "recipe.notFound")} text={blocked ? t("recipe.blockedText") : null}>
          <a className="btn primary" href="#/cook">
            {t("recipe.toCook")}
          </a>
        </EmptyState>
      </main>
    );
  }

  const match = matchRecipe(recipe, state.fridge, swapRule(state.profile, byId));
  const scaled = (line) => ({ ...line, qty: scaleQty(line.qty, line.unit, recipe.servings, portions) });
  const have = match.have.map(scaled);
  const missing = match.missing.map(scaled);
  const items = missing.map((l) => ({ id: l.id, amounts: [{ unit: l.unit, qty: l.qty }] }));
  const shops = state.profile.shops.length ? state.profile.shops : SHOPS;
  const cost = cheapestMix(items, prices, shops, today());
  const tags = dietTags(recipe, byId);
  const products = [...new Set(have.map((l) => l.instead ?? l.id))];
  const inSentence = (id) => (lang === "fr" ? byId[id].fr : byId[id].en.toLowerCase());

  function deleteIdea() {
    // Leave first: the page of a deleted recipe has nothing to show.
    navigate("/cook", { replace: true });
    removeIdea(recipe.id);
    toast(t("recipe.deleted"));
  }

  function addMissing() {
    dispatch({ type: "list/add", source: recipe.id, lines: missing });
    toast(t("recipe.added"), { label: t("recipe.openList"), onClick: () => navigate("/list") });
  }

  const row = (line, priced) => {
    const ingredient = byId[line.id];
    return (
      <>
        <span className="row-emoji" aria-hidden="true">
          {ingredient.emoji}
        </span>
        <span className="row-text">
          <span>{nameOf(ingredient)}</span>
          {lang !== "fr" && (
            <span className="fr-name" lang="fr">
              {capitalize(ingredient.fr)}
            </span>
          )}
          {line.instead && <span className="swap-note">{t("recipe.useInstead", { name: inSentence(line.instead) })}</span>}
          {priced && <BestPrice item={{ id: line.id, amounts: [{ unit: line.unit, qty: line.qty }] }} />}
        </span>
        <span className="row-amount">{formatAmount(line.qty, line.unit, lang, t)}</span>
      </>
    );
  };

  return (
    <main className="screen with-nav recipe">
      <div className="recipe-hero">
        <Picture src={recipe.photo} emoji={recipe.art.emoji} tone={recipe.art.tone} />
        <button type="button" className="round-btn floating" onClick={() => back("/cook")} aria-label={t("common.back")}>
          <Icon name="back" />
        </button>
      </div>

      <h1>{recipe.title[lang]}</h1>
      <p className="recipe-meta">
        <span className="meta-item">
          <Icon name="clock" size={16} /> {t("cook.minutes", { n: recipe.minutes })}
        </span>
        <span>{t("cook.ingredients", { have: match.haveCount, total: match.total })}</span>
        {recipe.ai && <AiTag />}
        {tags.map((tag) => (
          <span key={tag} className="tag">
            {t(`tag.${tag}`)}
          </span>
        ))}
      </p>

      {recipe.ai && <p className="muted">{t("recipe.aiNote")}</p>}

      <div className="portions">
        <strong>{t("recipe.portions")}</strong>
        <Stepper value={portions} min={1} max={20} onChange={setPortions} what={t("recipe.portions")} />
      </div>

      {missing.length > 0 ? (
        <section className="group">
          <h2>
            {t("recipe.missing")} <span className="count">{missing.length}</span>
          </h2>
          <ul className="rows">
            {missing.map((line) => (
              <li key={line.id}>
                <button type="button" className="ingredient-row missing" onClick={() => navigate(withQuery(route, { item: line.id }))} aria-label={t("recipe.look", { name: `${nameOf(byId[line.id])}, ${formatAmount(line.qty, line.unit, lang, t)}` })}>
                  {row(line, true)}
                  <Icon name="next" size={18} />
                </button>
              </li>
            ))}
          </ul>
          <div className="cost-box">
            <p>
              <strong>
                {cost.complete
                  ? t("recipe.extra", { cost: formatMoney(cost.total, lang) })
                  : cost.known
                    ? t("recipe.extraAtLeast", { cost: formatMoney(cost.total, lang) })
                    : t("recipe.extraUnknown", cost)}
              </strong>
            </p>
            {!cost.complete && cost.known > 0 && <p className="muted">{t("plan.partialNote", cost)}</p>}
            {cost.known > 0 && <p className="muted">{t("recipe.extraNote")}</p>}
          </div>
          <button type="button" className="btn primary" onClick={addMissing}>
            <Icon name="plus" size={18} /> {t("recipe.addMissing")}
          </button>
        </section>
      ) : (
        <p className="notice">✅ {t("recipe.nothingMissing")}</p>
      )}

      {have.length > 0 && (
        <section className="group">
          <h2>
            {t("recipe.have")} <span className="count">{have.length}</span>
          </h2>
          <ul className="rows">
            {have.map((line) => (
              <li key={line.id} className="ingredient-row">
                {row(line)}
                <span className="have-check">
                  <Icon name="check" size={14} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.profile.allergies.length > 0 && <p className="warning">⚠️ {t("recipe.checkLabel")}</p>}

      <section className="group">
        <h2>{t("recipe.steps")}</h2>
        <ol className="steps">
          {recipe.steps[lang].map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </section>

      <button type="button" className={`btn ${missing.length ? "outline" : "primary"}`} onClick={() => (have.length ? setCooked(true) : toast(t("recipe.cookedToast")))}>
        {t("recipe.cooked")}
      </button>

      {recipe.ai && (
        <button type="button" className="btn ghost" onClick={() => setDeleting(true)}>
          <Icon name="trash" size={18} /> {t("recipe.deleteIdea")}
        </button>
      )}

      {cooked && <CookedSheet ids={products} onClose={() => setCooked(false)} />}
      {deleting && (
        <Sheet title={t("recipe.deleteTitle")} onClose={() => setDeleting(false)}>
          <p>{t("recipe.deleteText")}</p>
          <button type="button" className="btn danger solid" onClick={deleteIdea}>
            {t("recipe.deleteConfirm")}
          </button>
          <button type="button" className="btn outline" onClick={() => setDeleting(false)}>
            {t("common.cancel")}
          </button>
        </Sheet>
      )}
    </main>
  );
}
