import { useEffect, useRef, useState } from "react";
import { AiTag } from "../components/Chips.jsx";
import { Picture } from "../components/Picture.jsx";
import { EmptyState } from "../components/States.jsx";
import { Icon } from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import { useI18n } from "../i18n/index.jsx";
import { capitalize } from "../lib/french.js";
import { fridgeProducts, MIN_PRODUCTS } from "../lib/ideas.js";
import { allowedRecipes, dietTags, groupMatches, matchRecipe, swapRule } from "../lib/match.js";
import { useCatalog, useStore } from "../lib/store.jsx";

const FIRST = 8; // cards per group before "Show more"

// What the server or the connection said, in plain words. Anything else: the server did not answer.
const IDEA_ERRORS = {
  offline: "offline",
  daily_limit: "limit",
  daily_total: "limit",
  too_many_tries: "tooMany",
  ai_busy: "busy",
  ai_down: "down",
  ai_bad_answer: "badAnswer",
  ai_setup: "setup",
  setup: "setup",
  not_found: "setup", // the server has not been updated yet
  origin_not_allowed: "setup",
};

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
            {recipe.ai && <AiTag />}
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

/** Asks for new ideas. The request itself lives in the store, so it carries on elsewhere. */
function IdeasCard({ products }) {
  const { t } = useI18n();
  const { ideaJob, askIdeas } = useStore();
  const waiting = ideaJob.status === "waiting";
  const failed = ideaJob.status === "error";

  return (
    <section className="ideas-card" aria-labelledby="ideas-title">
      <h2 id="ideas-title">{t("cook.ideasTitle")}</h2>
      <div className="ideas-live" aria-live="polite">
        {waiting && (
          <p className="ideas-wait">
            <span className="ideas-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {t("cook.ideasWait")}
          </p>
        )}
        {failed && <p className="warning">{t(`cook.ideasError.${IDEA_ERRORS[ideaJob.error] ?? "server"}`)}</p>}
      </div>
      {waiting || products >= MIN_PRODUCTS ? (
        // aria-disabled, not disabled: the focus stays on the button while waiting.
        <button type="button" className="btn primary" aria-disabled={waiting} onClick={() => !waiting && askIdeas()}>
          {t(failed ? "common.retry" : "cook.ideasButton")}
        </button>
      ) : (
        <p className="muted">{t("cook.ideasNeed", { count: MIN_PRODUCTS })}</p>
      )}
    </section>
  );
}

function Group({ title, matches, note, limit = Infinity, open, onMore }) {
  const { t } = useI18n();
  const list = useRef(null);
  const moveFocus = useRef(false);
  const shown = open ? matches : matches.slice(0, limit);

  // The button goes away: the focus moves on to the first card it brought.
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    list.current?.children[limit]?.querySelector("a")?.focus({ preventScroll: true });
  }, [open, limit]);

  return (
    <section className="group">
      <h2>
        {title} <span className="count">{matches.length}</span>
      </h2>
      {note && <p className="muted">{note}</p>}
      <ul className="card-list" ref={list}>
        {shown.map((m) => (
          <RecipeCard key={m.recipe.id} match={m} />
        ))}
      </ul>
      {shown.length < matches.length && (
        <button
          type="button"
          className="btn small outline"
          onClick={() => {
            moveFocus.current = true;
            onMore();
          }}
        >
          {t("cook.showMore", { count: matches.length - shown.length })}
        </button>
      )}
    </section>
  );
}

export function Cook() {
  const { t } = useI18n();
  const { state, ideaJob, ideasTold } = useStore();
  const { recipes, byId } = useCatalog();
  const toast = useToast();
  const [opened, setOpened] = useState({});
  const allowed = allowedRecipes(recipes, state.profile, byId);
  const canSwap = swapRule(state.profile, byId);
  const toMatch = (r) => matchRecipe(r, state.fridge, canSwap);
  // The ideas just received stand on their own at the top, and nowhere else.
  const fresh = ideaJob.fresh.flatMap((id) => allowed.filter((r) => r.id === id)).map(toMatch);
  const groups = groupMatches(allowed.filter((r) => !ideaJob.fresh.includes(r.id)).map(toMatch));
  const hidden = recipes.length - allowed.length;
  const freshReady = fresh.some((m) => !m.missing.length);

  // Said once, also when the answer arrived while the person was on another screen.
  useEffect(() => {
    if (ideaJob.status !== "done" || ideaJob.told) return;
    toast(t("cook.ideasNew", { count: ideaJob.fresh.length }));
    ideasTold();
  }, [ideaJob, toast, t, ideasTold]);

  return (
    <main className="screen with-nav">
      <header className="page-head">
        <h1>{t("cook.title")}</h1>
        <p className="muted">{t("cook.from", { count: Object.keys(state.fridge).length })}</p>
      </header>

      <IdeasCard products={fridgeProducts(state.fridge, state.profile, byId).length} />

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

      {fresh.length > 0 && <Group title={t("cook.ideasGroup")} matches={fresh} />}

      {allowed.length > 0 &&
        ["ready", "few", "shop"]
          .filter((key) => groups[key].length > 0 || (key === "ready" && !freshReady))
          .map((key) => (
            <Group
              key={key}
              title={t(`cook.${key}`)}
              matches={groups[key]}
              note={key === "ready" && !groups.ready.length ? t(groups.few.length ? "cook.readyEmpty" : "cook.readyEmptyShop") : null}
              limit={FIRST}
              open={opened[key]}
              onMore={() => setOpened((o) => ({ ...o, [key]: true }))}
            />
          ))}

      {hidden > 0 && <p className="muted center">{t("cook.hidden", { count: hidden })}</p>}
    </main>
  );
}
