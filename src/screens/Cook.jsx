import { SampleBadge } from "../components/Chips.jsx";
import { Picture } from "../components/Picture.jsx";
import { EmptyState } from "../components/States.jsx";
import { Icon } from "../components/Icon.jsx";
import { useI18n } from "../i18n/index.jsx";
import { capitalize } from "../lib/french.js";
import { allowedRecipes, dietTags, groupMatches, matchRecipe } from "../lib/match.js";
import { useCatalog, useStore } from "../lib/store.jsx";

export function MissingChip({ ingredient }) {
  const { lang, nameOf } = useI18n();
  return (
    <span className="missing-chip">
      <span aria-hidden="true">{ingredient.emoji}</span> {nameOf(ingredient)}
      {lang !== "fr" && ingredient.fr !== ingredient.en.toLowerCase() && <span className="fr-name" lang="fr"> · {capitalize(ingredient.fr)}</span>}
    </span>
  );
}

function RecipeCard({ match }) {
  const { t, lang } = useI18n();
  const { byId } = useCatalog();
  const { recipe, missing, haveCount, total, soonCount } = match;
  const tag = dietTags(recipe, byId)[0];

  return (
    <li>
      <a className="recipe-card" href={`#/cook/${recipe.id}`}>
        <span className="recipe-photo">
          <Picture src={recipe.photo} emoji={recipe.art.emoji} tone={recipe.art.tone} />
          <span className="photo-chip">
            <Icon name="clock" size={14} /> {t("cook.minutes", { n: recipe.minutes })}
          </span>
        </span>
        <span className="recipe-info">
          <span className="recipe-title">{recipe.title[lang]}</span>
          <span className="recipe-meta">
            <span>{t("cook.ingredients", { have: haveCount, total })}</span>
            {tag && <span className="tag">{t(`tag.${tag}`)}</span>}
            {soonCount > 0 && <span className="tag soon">⏳ {t("cook.usesSoon")}</span>}
          </span>
          <span className="bar brown thin">
            <span style={{ width: `${(haveCount / total) * 100}%` }} />
          </span>
          {missing.length > 0 && (
            <span className="chips">
              {missing.map((line) => (
                <MissingChip key={line.id} ingredient={byId[line.id]} />
              ))}
            </span>
          )}
        </span>
      </a>
    </li>
  );
}

export function Cook() {
  const { t } = useI18n();
  const { state } = useStore();
  const { recipes, byId } = useCatalog();
  const allowed = allowedRecipes(recipes, state.profile, byId);
  const groups = groupMatches(allowed.map((r) => matchRecipe(r, state.fridge)));
  const hidden = recipes.length - allowed.length;

  return (
    <main className="screen with-nav">
      <header className="page-head">
        <h1>{t("cook.title")}</h1>
        <p className="muted">
          {t("cook.from", { count: Object.keys(state.fridge).length })} <SampleBadge of="recipes" />
        </p>
      </header>

      {Object.keys(state.fridge).length === 0 && allowed.length > 0 && (
        <a className="notice notice-link" href="#/fridge">
          🧊 {t("fridge.emptyText")}
        </a>
      )}

      {allowed.length === 0 && (
        <EmptyState emoji="🍽️" title={t("cook.emptyTitle")} text={t("cook.emptyText")}>
          <a className="btn primary" href="#/profile">
            {t("cook.emptyAction")}
          </a>
        </EmptyState>
      )}

      {allowed.length > 0 &&
        ["ready", "few", "shop"].filter((key) => key === "ready" || groups[key].length > 0).map((key) => (
          <section key={key} className="group">
            <h2>
              {t(`cook.${key}`)} <span className="count">{groups[key].length}</span>
            </h2>
            {key === "ready" && groups.ready.length === 0 && <p className="muted">{t(groups.few.length ? "cook.readyEmpty" : "cook.readyEmptyShop")}</p>}
            <ul className="card-list">
              {groups[key].map((m) => (
                <RecipeCard key={m.recipe.id} match={m} />
              ))}
            </ul>
          </section>
        ))}

      {hidden > 0 && <p className="muted center">{t("cook.hidden", { count: hidden })}</p>}
    </main>
  );
}
