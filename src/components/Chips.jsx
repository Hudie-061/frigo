import { SHOP_NAMES } from "../lib/basket.js";
import { useI18n } from "../i18n/index.jsx";
import { useCatalog } from "../lib/store.jsx";

/** A neutral chip with the shop's name. No supermarket logos. */
export function ShopChip({ shop }) {
  return <span className={`shop-chip shop-${shop}`}>{SHOP_NAMES[shop]}</span>;
}

/** Shown only while the data behind it ("prices") really is sample data. */
export function SampleBadge({ of }) {
  const { t } = useI18n();
  const { sample } = useCatalog();
  if (!sample[of]) return null;
  const what = t("common.samplePrices");
  return (
    <span className="sample-badge" title={what}>
      {t("common.sample")}
      <span className="sr-only"> — {what}</span>
    </span>
  );
}

/** Marks a recipe written by AI. */
export function AiTag() {
  const { t } = useI18n();
  return <span className="tag ai">{t("cook.aiTag")}</span>;
}

/** A row of single-choice pills. options: [{ value, label }] */
export function Segmented({ label, options, value, onChange, scroll = false }) {
  return (
    <div className={`segmented ${scroll ? "scroll" : ""}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="pill" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
