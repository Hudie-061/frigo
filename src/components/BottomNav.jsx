import { useI18n } from "../i18n/index.jsx";
import { Icon } from "./Icon.jsx";

const TABS = [
  { id: "fridge", icon: "fridge" },
  { id: "cook", icon: "pan" },
  { id: "plan", icon: "calendar" },
  { id: "list", icon: "list" },
  { id: "profile", icon: "profile" },
];

export function BottomNav({ active }) {
  const { t } = useI18n();
  return (
    <nav className="bottom-nav" aria-label={t("nav.label")}>
      {TABS.map((tab) => (
        <a key={tab.id} href={`#/${tab.id}`} aria-current={active === tab.id ? "page" : undefined}>
          <Icon name={tab.icon} />
          <span>{t(`nav.${tab.id}`)}</span>
        </a>
      ))}
    </nav>
  );
}
