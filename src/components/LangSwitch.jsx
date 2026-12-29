import { useI18n } from "../i18n/index.jsx";
import { useStore } from "../lib/store.jsx";
import { Segmented } from "./Chips.jsx";

export function LangSwitch() {
  const { t, lang } = useI18n();
  const { dispatch } = useStore();
  return (
    <Segmented
      label={t("lang.label")}
      value={lang}
      onChange={(next) => dispatch({ type: "lang", lang: next })}
      options={[
        { value: "en", label: "EN" },
        { value: "fr", label: "FR" },
      ]}
    />
  );
}
