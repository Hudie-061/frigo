import { Sheet } from "../components/Sheet.jsx";
import { useI18n } from "../i18n/index.jsx";
import { askDutch, askFrench } from "../lib/french.js";
import { back, withQuery } from "../lib/router.js";
import { useCatalog } from "../lib/store.jsx";

/** Full screen, very large: hand the phone to someone in the shop. */
export function AskInStore({ id, route }) {
  const { t } = useI18n();
  const { byId } = useCatalog();
  const ingredient = byId[id];
  if (!ingredient) return null;

  return (
    <Sheet title={t("ask.title")} full onClose={() => back(withQuery(route, { ask: null }))}>
      <div className="ask">
        <span className="ask-emoji" aria-hidden="true">
          {ingredient.emoji}
        </span>
        <p className="ask-fr" lang="fr">
          {askFrench(ingredient)}
        </p>
        <div className="ask-nl">
          <span className="muted">{t("ask.dutch")}</span>
          <p lang="nl">{askDutch(ingredient)}</p>
        </div>
      </div>
    </Sheet>
  );
}
