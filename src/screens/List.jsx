import { BestPrice } from "../components/BestPrice.jsx";
import { ShopChip } from "../components/Chips.jsx";
import { Icon } from "../components/Icon.jsx";
import { EmptyState } from "../components/States.jsx";
import { useToast } from "../components/Toast.jsx";
import { useI18n } from "../i18n/index.jsx";
import { basketTotals, SHOPS } from "../lib/basket.js";
import { formatAmounts, formatMoney } from "../lib/format.js";
import { copyText } from "../lib/clipboard.js";
import { capitalize } from "../lib/french.js";
import { today, useShopping } from "../lib/hooks.js";
import { allergenHits } from "../lib/match.js";
import { navigate, withQuery } from "../lib/router.js";
import { listText } from "../lib/listText.js";
import { useCatalog, useStore } from "../lib/store.jsx";

const AISLES = ["produce", "meat", "fish", "dairy", "bakery", "grocery", "canned", "sauces", "spices"];

function Row({ item, route }) {
  const { t, lang, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const { byId } = useCatalog();
  const toast = useToast();
  const ingredient = byId[item.id];
  const ticked = Boolean(state.ticked[item.id]);
  const name = nameOf(ingredient);
  const warnings = allergenHits(ingredient, state.profile);

  function tick() {
    dispatch({ type: "list/tick", id: item.id });
    if (!ticked) {
      toast(t("list.moveAsk"), {
        label: t("list.move", { count: 1 }),
        onClick: () => dispatch({ type: "list/bought", ids: [item.id] }),
      });
    }
  }

  return (
    <li className={`list-row ${ticked ? "ticked" : ""}`}>
      <button type="button" className="list-main" onClick={() => navigate(withQuery(route, { item: item.id }))} aria-label={t("list.details", { name })}>
        <span className="row-emoji" aria-hidden="true">
          {ingredient.emoji}
        </span>
        <span className="row-text">
          <span className="list-name">{name}</span>
          {lang !== "fr" && (
            <span className="fr-name" lang="fr">
              {capitalize(ingredient.fr)}
            </span>
          )}
          <span className="muted">{t("list.needed", { amount: formatAmounts(item.amounts, lang, t) })}</span>
          <BestPrice item={item} />
          {warnings.length > 0 && <span className="row-warning">⚠️ {t("list.warning", { list: warnings.map((a) => t(`allergen.${a}`)).join(", ") })}</span>}
        </span>
      </button>
      <button type="button" className="icon-btn" onClick={() => dispatch({ type: "list/remove", id: item.id })} aria-label={t("list.removeItem", { name })}>
        <Icon name="close" size={16} />
      </button>
      <button type="button" role="checkbox" aria-checked={ticked} className="tick" onClick={tick} aria-label={t("list.tick", { name })}>
        <span>{ticked && <Icon name="check" size={16} />}</span>
      </button>
    </li>
  );
}

function Compare({ items }) {
  const { t, lang } = useI18n();
  const { state } = useStore();
  const { prices } = useCatalog();
  const shops = state.profile.shops.length ? state.profile.shops : SHOPS;
  const { rows, cheapest } = basketTotals(items, prices, shops, today());

  return (
    <section className="compare">
      <div className="section-head">
        <h2>{t("list.compare")}</h2>
      </div>
      <ul className="rows">
        {rows.map((row) => (
          <li key={row.shop} className={`compare-row ${cheapest === row.shop ? "best" : ""}`}>
            <ShopChip shop={row.shop} />
            <span className="compare-info">
              <span>{t("list.priced", row)}</span>
              {cheapest === row.shop && <span className="tag best-tag">{t("list.cheapest")}</span>}
            </span>
            <span className="compare-total">
              {row.total === null ? (
                <span className="muted">{t("list.noPrice")}</span>
              ) : (
                <strong className={row.complete ? "" : "partial"}>
                  {row.approx && "≈ "}
                  {row.complete ? formatMoney(row.total, lang) : t("list.atLeast", { cost: formatMoney(row.total, lang) })}
                </strong>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted">{t("list.compareNote")}</p>
    </section>
  );
}

export function List({ route }) {
  const { t, lang, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const { byId } = useCatalog();
  const { items } = useShopping();
  const toast = useToast();

  const boughtIds = items.filter((i) => state.ticked[i.id]).map((i) => i.id);
  const text = () => listText({ items, byId, ticked: state.ticked, aisles: AISLES, lang, nameOf, t });

  async function copy() {
    try {
      await copyText(text());
      toast(t("list.copied"));
    } catch {
      toast(t("list.copyFailed"));
    }
  }

  async function share() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: t("list.title"), text: text() });
    } catch (e) {
      if (e.name !== "AbortError") copy();
    }
  }

  return (
    <main className="screen with-nav">
      <header className="page-head">
        <h1>{t("list.title")}</h1>
        {items.length > 0 && (
          <div className="list-notes">
            <span className="pill-note">{t("list.done", { done: boughtIds.length, count: items.length })}</span>
          </div>
        )}
      </header>

      {items.length === 0 ? (
        <EmptyState emoji="🛒" title={t("list.emptyTitle")} text={t("list.emptyText")}>
          <a className="btn primary" href="#/cook">
            {t("list.findRecipe")}
          </a>
        </EmptyState>
      ) : (
        <>
          <div className="button-pair">
            <button type="button" className="btn outline" onClick={copy}>
              <Icon name="copy" size={18} /> {t("list.copy")}
            </button>
            <button type="button" className="btn outline" onClick={share}>
              <Icon name="share" size={18} /> {t("list.share")}
            </button>
          </div>
          {boughtIds.length > 0 && (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                dispatch({ type: "list/bought", ids: boughtIds });
                toast(t("list.moved"));
              }}
            >
              <Icon name="fridge" size={18} /> {t("list.move", { count: boughtIds.length })}
            </button>
          )}

          {AISLES.map((aisle) => {
            const group = items.filter((i) => byId[i.id].aisle === aisle);
            if (!group.length) return null;
            return (
              <section key={aisle} className="aisle">
                <h2>{t(`aisle.${aisle}`)}</h2>
                <ul className="rows">
                  {group.map((item) => (
                    <Row key={item.id} item={item} route={route} />
                  ))}
                </ul>
              </section>
            );
          })}

          <Compare items={items} />
        </>
      )}
    </main>
  );
}
