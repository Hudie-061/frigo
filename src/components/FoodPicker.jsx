// Search, category pills and the tile grid. Used by onboarding and by "Add food".
import { useState } from "react";
import { useI18n } from "../i18n/index.jsx";
import { matchesSearch } from "../lib/search.js";
import { Segmented } from "./Chips.jsx";
import { SearchField } from "./SearchField.jsx";
import { Tile } from "./Tile.jsx";

export const CATEGORIES = ["all", "fresh", "meat", "fridge", "pantry"];

export function CategoryFilter({ value, onChange }) {
  const { t } = useI18n();
  return <Segmented scroll label={t("filter.label")} value={value} onChange={onChange} options={CATEGORIES.map((c) => ({ value: c, label: t(`filter.${c}`) }))} />;
}

export function FoodPicker({ ingredients, selected, onToggle }) {
  const { t, nameOf } = useI18n();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const shown = ingredients.filter((i) => (category === "all" || i.category === category) && matchesSearch(i, query));

  return (
    <>
      <SearchField value={query} onChange={setQuery} placeholder={t("fridge.searchAll")} />
      <CategoryFilter value={category} onChange={setCategory} />
      {shown.length === 0 && <p className="muted">{t("states.noSearch", { query })}</p>}
      <div className="tile-grid">
        {shown.map((i) => (
          <Tile key={i.id} emoji={i.emoji} label={nameOf(i)} selected={Boolean(selected[i.id])} onClick={() => onToggle(i.id)} />
        ))}
      </div>
    </>
  );
}
