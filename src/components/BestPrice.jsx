import { useI18n } from "../i18n/index.jsx";
import { bestOffer, SHOP_NAMES, SHOPS, unitPrice } from "../lib/basket.js";
import { formatMoney } from "../lib/format.js";
import { today } from "../lib/hooks.js";
import { useCatalog, useStore } from "../lib/store.jsx";

/** Where an item costs least, on one line: "€0.89 · Lidl", "2 × €1.09 · Colruyt" or an honest "unknown". */
export function BestPrice({ item }) {
  const { t, lang } = useI18n();
  const { state } = useStore();
  const { prices, byId } = useCatalog();
  const shops = state.profile.shops.length ? state.profile.shops : SHOPS;
  const best = bestOffer(item, prices, shops, today());
  if (!best) {
    const atLidl = shops.includes("lidl") && byId[item.id].usuallyAtLidl;
    return <span className="best-price unknown">{t(atLidl ? "product.lidlUsual" : "product.unknown")}</span>;
  }
  if (best.offer.step) {
    return (
      <span className="best-price">
        ≈ <strong>{formatMoney(best.cost, lang)}</strong> ({t("product.perKg", { price: formatMoney(unitPrice(best.offer).value, lang) })}) · {SHOP_NAMES[best.shop]}
      </span>
    );
  }
  return (
    <span className="best-price">
      {best.packs > 1 && `${best.packs} × `}
      <strong>{formatMoney(best.offer.price, lang)}</strong> · {SHOP_NAMES[best.shop]}
    </span>
  );
}
