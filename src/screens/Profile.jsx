import { useEffect, useState } from "react";
import { APPLIANCES } from "../components/art/Kitchen.jsx";
import { Icon } from "../components/Icon.jsx";
import { LangSwitch } from "../components/LangSwitch.jsx";
import { PrefsFile } from "../components/PrefsFile.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { useToast } from "../components/Toast.jsx";
import { useI18n } from "../i18n/index.jsx";
import { saveName } from "../lib/api.js";
import { SHOP_NAMES, SHOPS } from "../lib/basket.js";
import { kv } from "../lib/db.js";
import { formatMoney } from "../lib/format.js";
import { WEEKDAYS } from "../lib/plan.js";
import { navigate } from "../lib/router.js";
import { toggle } from "../lib/state.js";
import { useCatalog, useStore } from "../lib/store.jsx";

const NOT_SAVED = {
  offline: "profile.notSaved.offline",
  too_many_tries: "profile.notSaved.tooMany",
  setup: "profile.notSaved.setup",
  origin_not_allowed: "profile.notSaved.setup",
};

function Setting({ step, label, value }) {
  return (
    <li>
      <a className="setting" href={`#/edit/${step}`}>
        <span className="row-text">
          <strong>{label}</strong>
          <span className="muted">{value}</span>
        </span>
        <Icon name="next" size={18} />
      </a>
    </li>
  );
}

export function Profile() {
  const { t, lang, nameOf } = useI18n();
  const { state, dispatch } = useStore();
  const { byId } = useCatalog();
  const [name, setName] = useState(state.session.name);
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const p = state.profile;

  const join = (list, empty = "profile.none") => (list.length ? list.join(", ") : t(empty));
  const dislike = (key) => (key.startsWith("group:") ? t(`group.${key.slice(6)}`) : byId[key] ? nameOf(byId[key]) : key);

  // Follows a name changed elsewhere, cleaned by the server, or put back after a failed save.
  useEffect(() => setName(state.session.name), [state.session.name]);

  async function rename() {
    const { code, name: old } = state.session;
    const clean = name.trim();
    if (!clean || clean === old) return setName(old);
    const change = (was, next) => dispatch({ type: "session/name", code, was, name: next });
    change(old, clean);
    try {
      change(clean, (await saveName(code, clean)).name);
    } catch (e) {
      if (e.code === "bad_code") return dispatch({ type: "revoke", code });
      change(clean, old);
      toast(t(NOT_SAVED[e.code] || "profile.notSaved.server"));
    }
  }

  function reset() {
    kv.del("state").catch(() => {});
    dispatch({ type: "reset" });
    navigate("/access", { replace: true });
  }

  return (
    <main className="screen with-nav">
      <header className="page-head">
        <h1>{t("profile.title")}</h1>
      </header>

      <label className="field">
        <span className="field-label">{t("profile.name")}</span>
        <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      </label>

      <div className="section-head">
        <strong>{t("lang.label")}</strong>
        <LangSwitch />
      </div>

      <ul className="settings">
        <Setting step="household" label={t("profile.household")} value={[t("building.adults", { count: p.adults }), t("building.kids", { count: p.kids })].join(" · ")} />
        <Setting step="meals" label={t("profile.meals")} value={join(["lunch", "dinner", "lunchbox", "mealprep"].filter((m) => p.meals.includes(m)).map((m) => t(`onb.meals.${m}`)))} />
        <Setting step="days" label={t("profile.days")} value={join(WEEKDAYS.filter((d) => p.days.includes(d)).map((d) => t(`day.${d}.abbr`)))} />
        <Setting step="budget" label={t("profile.budget")} value={formatMoney(p.budget, lang, { decimals: 0 })} />
        <Setting step="mood" label={t("profile.mood")} value={join(p.moods.map((m) => t(`mood.${m}`)), "profile.noneFeminine")} />
        <Setting step="diet" label={t("profile.diet")} value={p.diets.length ? join(p.diets.map((d) => t(`diet.${d}`))) : t("diet.none")} />
        <Setting step="dislikes" label={t("profile.dislikes")} value={join(p.dislikes.map(dislike))} />
        <Setting step="allergies" label={t("profile.allergies")} value={join(p.allergies.map((a) => t(`allergen.${a}`)), "profile.noneFeminine")} />
        <Setting step="kitchen" label={t("profile.appliances")} value={join(APPLIANCES.filter((a) => p.appliances.includes(a)).map((a) => t(`appliance.${a}`)))} />
      </ul>

      <section className="group">
        <h2>{t("profile.shops")}</h2>
        <div className="shop-toggles">
          {SHOPS.map((shop) => {
            const on = p.shops.includes(shop);
            return (
              <button
                key={shop}
                type="button"
                className="choice-chip"
                aria-pressed={on}
                disabled={on && p.shops.length === 1}
                onClick={() => dispatch({ type: "profile", patch: { shops: toggle(p.shops, shop) } })}
              >
                {on && <Icon name="check" size={14} />} {SHOP_NAMES[shop]}
              </button>
            );
          })}
        </div>
        <p className="muted">{t("profile.shopsHint")}</p>
      </section>

      <PrefsFile />

      <p className="muted center">{t("profile.privacy")}</p>
      <button type="button" className="btn danger" onClick={() => setConfirm(true)}>
        {t("profile.reset")}
      </button>

      {confirm && (
        <Sheet title={t("profile.resetTitle")} onClose={() => setConfirm(false)}>
          <p>{t("profile.resetText")}</p>
          <button type="button" className="btn danger solid" onClick={reset}>
            {t("profile.resetConfirm")}
          </button>
          <button type="button" className="btn outline" onClick={() => setConfirm(false)}>
            {t("common.cancel")}
          </button>
        </Sheet>
      )}
    </main>
  );
}
