// One component per question. Each reads the profile and writes changes straight back,
// so the same steps serve onboarding and editing from Profile.
import { useState } from "react";
import { Kitchen, APPLIANCES } from "../../components/art/Kitchen.jsx";
import { TableIllustration } from "../../components/art/TableIllustration.jsx";
import { FoodPicker } from "../../components/FoodPicker.jsx";
import { Icon } from "../../components/Icon.jsx";
import { OptionRow } from "../../components/OptionRow.jsx";
import { SearchField } from "../../components/SearchField.jsx";
import { Stepper } from "../../components/Stepper.jsx";
import { Tile } from "../../components/Tile.jsx";
import { useI18n } from "../../i18n/index.jsx";
import { formatMoney } from "../../lib/format.js";
import { ALLERGENS, DIETS } from "../../lib/match.js";
import { WEEKDAYS } from "../../lib/plan.js";
import { matchesSearch, fold } from "../../lib/search.js";
import { toggle } from "../../lib/state.js";
import { useCatalog, useStore } from "../../lib/store.jsx";

function Household({ profile, update }) {
  const { t } = useI18n();
  const rows = [
    ["adults", 1, 8, "adultsHint"],
    ["kids", 0, 6, "kidsHint"],
  ];
  return (
    <>
      <TableIllustration adults={profile.adults} kids={profile.kids} label={t("onb.household.table", { adults: t("building.adults", { count: profile.adults }), kids: t("building.kids", { count: profile.kids }) })} />
      <div className="stack">
        {rows.map(([key, min, max, hint]) => (
          <div className="person-row" key={key}>
            <span className={`person-icon ${key}`}>
              <Icon name="profile" />
            </span>
            <span className="person-text">
              <strong>{t(`onb.household.${key}`)}</strong>
              <span className="muted">{t(`onb.household.${hint}`)}</span>
            </span>
            <Stepper value={profile[key]} min={min} max={max} what={t(`onb.household.${key}`)} onChange={(v) => update({ [key]: v })} />
          </div>
        ))}
      </div>
    </>
  );
}

const MEALS = { lunch: "🥪", dinner: "🍝", lunchbox: "🎒", mealprep: "🍱" };

function Meals({ profile, update }) {
  const { t } = useI18n();
  return (
    <div className="stack">
      {Object.entries(MEALS).map(([id, emoji]) => (
        <OptionRow
          key={id}
          emoji={emoji}
          title={t(`onb.meals.${id}`)}
          hint={t(`onb.meals.${id}Hint`)}
          selected={profile.meals.includes(id)}
          onClick={() => update({ meals: toggle(profile.meals, id) })}
        />
      ))}
    </div>
  );
}

function Days({ profile, update }) {
  const { t } = useI18n();
  return (
    <div className="days-wrap">
      <div className="days">
        {WEEKDAYS.map((day) => {
          const on = profile.days.includes(day);
          return (
            <button key={day} type="button" className={`day ${on ? "selected" : ""}`} aria-pressed={on} aria-label={t(`day.${day}.long`)} onClick={() => update({ days: toggle(profile.days, day) })}>
              <span aria-hidden="true">{t(`day.${day}.short`)}</span>
              <span className="day-check" aria-hidden="true">
                {on && <Icon name="check" size={12} />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="muted center">{t("onb.days.hint")}</p>
    </div>
  );
}

const MIN = 25;
const MAX = 130;

function Budget({ profile, update }) {
  const { t, lang } = useI18n();
  const text = formatMoney(profile.budget, lang, { decimals: 0 }) + (profile.budget >= MAX ? "+" : "");
  return (
    <div className="budget">
      <output className="budget-value">{text}</output>
      <span className="muted">{t("onb.budget.perWeek")}</span>
      <input
        type="range"
        className="slider"
        min={MIN}
        max={MAX}
        value={profile.budget}
        onChange={(e) => update({ budget: Number(e.target.value) })}
        aria-label={t("onb.budget.label")}
        aria-valuetext={text}
        style={{ "--fill": `${((profile.budget - MIN) / (MAX - MIN)) * 100}%` }}
      />
      <div className="slider-ends">
        <span>{formatMoney(MIN, lang, { decimals: 0 })}</span>
        <span>{formatMoney(MAX, lang, { decimals: 0 })}+</span>
      </div>
    </div>
  );
}

const MOODS = { quick: "⚡", "low-cal": "🪶", family: "👨‍👩‍👧", comfort: "🍲", "high-protein": "💪", mediterranean: "🫒", asian: "🥢" };

function Mood({ profile, update }) {
  const { t } = useI18n();
  return (
    <>
      <div className="tile-grid two">
        {Object.entries(MOODS).map(([id, emoji]) => (
          <Tile key={id} emoji={emoji} label={t(`mood.${id}`)} selected={profile.moods.includes(id)} onClick={() => update({ moods: toggle(profile.moods, id) })} />
        ))}
      </div>
      <p className="muted center">{t("onb.mood.hint")}</p>
    </>
  );
}

const DIET_EMOJI = { none: "🍽️", vegetarian: "🥕", vegan: "🌱", pescatarian: "🐟", "gluten-free": "🌾", "dairy-free": "🥛", "no-pork": "🐖" };

function Diet({ profile, update }) {
  const { t } = useI18n();
  return (
    <div className="tile-grid two">
      {["none", ...Object.keys(DIETS)].map((id) => (
        <Tile
          key={id}
          emoji={DIET_EMOJI[id]}
          label={t(`diet.${id}`)}
          hint={t(`diet.${id}Hint`)}
          selected={id === "none" ? !profile.diets.length : profile.diets.includes(id)}
          onClick={() => update({ diets: id === "none" ? [] : toggle(profile.diets, id) })}
        />
      ))}
    </div>
  );
}

/** Common dislikes first; search reaches every other ingredient. */
const DISLIKES = [
  ["group:pork", "🥓"], ["group:beef", "🥩"], ["group:mushrooms", "🍄"], ["group:seafood", "🦐"],
  ["group:olives", "🫒"], ["group:spicy", "🌶️"], ["group:tofu", "🥡"], ["aubergine", "🍆"],
  ["group:coconut", "🥥"], ["group:coriander", "🌿"], ["group:chicken", "🍗"], ["group:fish", "🐟"],
  ["onions", "🧅"], ["tomatoes", "🍅"], ["peppers", "🫑"], ["broccoli", "🥦"],
  ["avocado", "🥑"], ["eggs", "🥚"], ["honey", "🍯"], ["garlic", "🧄"],
];

function Dislikes({ profile, update }) {
  const { t, nameOf } = useI18n();
  const { ingredients, byId } = useCatalog();
  const [query, setQuery] = useState("");
  const q = fold(query.trim());

  const label = (key) => (key.startsWith("group:") ? t(`group.${key.slice(6)}`) : nameOf(byId[key]));
  const common = DISLIKES.filter(([key]) => !q || fold(label(key)).includes(q));
  const listed = new Set(DISLIKES.map(([key]) => key));
  const extra = ingredients
    .filter((i) => !listed.has(i.id) && (profile.dislikes.includes(i.id) || (q && matchesSearch(i, query))))
    .map((i) => [i.id, i.emoji]);
  const chips = [...common, ...extra];

  return (
    <>
      <SearchField value={query} onChange={setQuery} placeholder={t("onb.dislikes.search")} />
      <div className="chip-cloud">
        {chips.map(([key, emoji]) => (
          <button key={key} type="button" className="choice-chip" aria-pressed={profile.dislikes.includes(key)} onClick={() => update({ dislikes: toggle(profile.dislikes, key) })}>
            <span aria-hidden="true">{emoji}</span> {label(key)}
          </button>
        ))}
      </div>
      {!chips.length && <p className="muted">{t("states.noSearch", { query })}</p>}
      <p className="muted">{t("onb.dislikes.note")}</p>
    </>
  );
}

export const ALLERGEN_EMOJI = {
  gluten: "🌾", milk: "🥛", eggs: "🥚", peanuts: "🥜", nuts: "🌰", soybeans: "🫘", fish: "🐟",
  crustaceans: "🦐", sesame: "🥯", molluscs: "🦪", celery: "🥬", mustard: "🌭", sulphites: "🍷", lupin: "🌼",
};

function Allergies({ profile, update }) {
  const { t } = useI18n();
  return (
    <>
      <div className="tile-grid two">
        <Tile emoji="👍" label={t("allergen.none")} selected={!profile.allergies.length} onClick={() => update({ allergies: [] })} />
        {ALLERGENS.map((id) => (
          <Tile key={id} emoji={ALLERGEN_EMOJI[id]} label={t(`allergen.${id}`)} selected={profile.allergies.includes(id)} onClick={() => update({ allergies: toggle(profile.allergies, id) })} />
        ))}
      </div>
      <p className="muted">{t("onb.allergies.note")}</p>
    </>
  );
}

function Have() {
  const { state, dispatch } = useStore();
  const { ingredients } = useCatalog();
  return <FoodPicker ingredients={ingredients} selected={state.fridge} onToggle={(id) => dispatch({ type: "fridge/toggle", id })} />;
}

function KitchenStep({ profile, update }) {
  const { t } = useI18n();
  const all = APPLIANCES.every((a) => profile.appliances.includes(a));
  return (
    <>
      <Kitchen selected={profile.appliances} onToggle={(id) => update({ appliances: toggle(profile.appliances, id) })} />
      <button type="button" className="link-btn center" onClick={() => update({ appliances: all ? [] : [...APPLIANCES] })}>
        <span className="link-dot">
          <Icon name={all ? "minus" : "plus"} size={14} />
        </span>
        {t(all ? "onb.kitchen.clearAll" : "onb.kitchen.selectAll")}
      </button>
      {profile.appliances.length === 0 && <p className="muted center">{t("onb.kitchen.none")}</p>}
    </>
  );
}

export const STEPS = [
  { id: "household", Body: Household },
  { id: "meals", Body: Meals, valid: (p) => p.meals.length > 0 },
  { id: "days", Body: Days, valid: (p) => p.days.length > 0 },
  { id: "budget", Body: Budget },
  { id: "mood", Body: Mood },
  { id: "diet", Body: Diet },
  { id: "dislikes", Body: Dislikes },
  { id: "allergies", Body: Allergies },
  { id: "have", Body: Have },
  { id: "kitchen", Body: KitchenStep },
];
