import { useI18n } from "../i18n/index.jsx";
import { Icon } from "./Icon.jsx";

export function Stepper({ value, min, max, onChange, what }) {
  const { t } = useI18n();
  return (
    <div className="stepper">
      <button type="button" className="step-btn" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={t("common.decrease", { what })}>
        <Icon name="minus" size={18} />
      </button>
      <output className="step-value" aria-label={what}>
        {value}
      </output>
      <button type="button" className="step-btn solid" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={t("common.increase", { what })}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
