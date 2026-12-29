import { useState } from "react";
import { SampleBadge, ShopChip } from "../components/Chips.jsx";
import { Icon } from "../components/Icon.jsx";
import { Picture } from "../components/Picture.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { useI18n } from "../i18n/index.jsx";
import { cardPrice, isOld, offerFor, SHOP_NAMES, SHOPS, unitPrice, upcomingOffer } from "../lib/basket.js";
import { formatAmount, formatDate, formatMoney } from "../lib/format.js";
import { capitalize } from "../lib/french.js";
import { today } from "../lib/hooks.js";
import { nearestShopUrl, shopSearchUrl, SHOP_DOMAINS } from "../lib/links.js";
import { allergenHits } from "../lib/match.js";
import { back, navigate, withQuery } from "../lib/router.js";
import { useCatalog, useStore } from "../lib/store.jsx";

function ExternalLink({ href, icon, children, label }) {
  const { t } = useI18n();
  return (
    <a className="shop-link" href={href} target="_blank" rel="noreferrer" aria-label={`${label} — ${t("product.newTab")}`}>
      <Icon name={icon} size={16} /> {children}
    </a>
  );
}

const CARD_TEXT = { lidl: "product.cardLidl", delhaize: "product.cardDelhaize", colruyt: "product.cardColruyt" };

/** Name, pack facts and the card price of one offer, current or upcoming. */
function OfferFacts({ shop, offer, upcoming }) {
  const { t, lang } = useI18n();
  const day = today();
  const per = offer.step ? null : unitPrice(offer);
  const perKey = { kg: "product.perKg", l: "product.perL", pc: "product.perPc" };
  const card = cardPrice(offer, day);
  const date = (iso) => formatDate(iso, lang);
  return (
    <>
      {offer.name && <p className="offer-name">{offer.name}</p>}
      <p className="shop-facts">
        {per && <span>{t(perKey[per.per], { price: formatMoney(per.value, lang) })}</span>}
        {offer.step && <span>{offer.step > 1 ? t("product.byWeightPack", { amount: formatAmount(offer.step, "g", lang, t) }) : t("product.byWeight")}</span>}
        <span>{t("product.priceOn", { date: date(offer.date) })}</span>
        {offer.promoUntil && <span className="promo">{t(upcoming ? "product.until" : "product.promo", { date: date(offer.promoUntil) })}</span>}
      </p>
      {card && (
        <p className="card-price">
          {t(CARD_TEXT[shop], { price: formatMoney(card.price, lang) })}
          {card.until && `, ${t("product.until", { date: date(card.until) })}`}
        </p>
      )}
      {isOld(offer, day) && <p className="old-price">{t("product.old")}</p>}
    </>
  );
}

function ShopRow({ shop, ingredient }) {
  const { t, lang } = useI18n();
  const { prices } = useCatalog();
  const offer = offerFor(prices, ingredient.id, shop, today());
  const next = !offer && shop === "lidl" ? upcomingOffer(prices[ingredient.id]?.[shop], today()) : null;
  const pack = (o) => <span className="pack">{o.step ? "/ kg" : o.unit === "pc" ? `× ${o.size}` : formatAmount(o.size, o.unit, lang, t)}</span>;
  const pageKey = shop === "lidl" ? "product.leaflet" : "product.page";
  const unknownKey = shop !== "lidl" ? "product.unknown" : ingredient.usuallyAtLidl ? "product.lidlUsual" : "product.lidlNot";

  const url = (offer || next)?.url;

  return (
    <li className="shop-row">
      <div className="shop-line">
        <ShopChip shop={shop} />
        {offer && (
          <span className="price">
            {formatMoney(offer.price, lang)}
            {pack(offer)}
          </span>
        )}
        {next && (
          <span className="price upcoming">
            <span className="from">{t("product.from", { date: formatDate(next.promoFrom, lang) })}</span>
            {formatMoney(next.price, lang)}
            {pack(next)}
          </span>
        )}
        {!offer && !next && <span className="price-unknown">{t(unknownKey)}</span>}
      </div>
      {offer && <OfferFacts shop={shop} offer={offer} />}
      {next && <OfferFacts shop={shop} offer={next} upcoming />}
      <div className="shop-links">
        <ExternalLink href={url || shopSearchUrl(shop, ingredient.fr)} icon="out" label={`${SHOP_NAMES[shop]}: ${t(url ? pageKey : "product.searchOn", { site: SHOP_DOMAINS[shop] })}`}>
          {url ? t(pageKey) : t("product.searchOn", { site: SHOP_DOMAINS[shop] })}
        </ExternalLink>
        <ExternalLink href={nearestShopUrl(SHOP_NAMES[shop])} icon="pin" label={`${t("product.nearest")}: ${SHOP_NAMES[shop]}`}>
          {t("product.nearest")}
        </ExternalLink>
      </div>
    </li>
  );
}

export function ProductSheet({ id, route }) {
  const { t, lang, nameOf } = useI18n();
  const { state } = useStore();
  const { byId, prices } = useCatalog();
  const [broken, setBroken] = useState(null);
  const ingredient = byId[id];
  if (!ingredient) return null;

  const preferred = state.profile.shops;
  const shops = [...SHOPS].sort((a, b) => preferred.includes(b) - preferred.includes(a));
  const warnings = allergenHits(ingredient, state.profile);
  const image = shops.map((s) => offerFor(prices, id, s, today())?.image).find(Boolean);
  const photo = image && image !== broken;

  return (
    <Sheet title={nameOf(ingredient)} onClose={() => back(withQuery(route, { item: null, ask: null }))} className="tall product">
      <figure className={`pack-area ${photo ? "has-photo" : ""}`}>
        <Picture key={image} src={image} emoji={ingredient.emoji} tone="cream" onError={() => setBroken(image)} />
        {!photo && <figcaption>{t("product.noPhoto")}</figcaption>}
      </figure>

      <p className="shelf-name">
        <span className="muted">{t("product.shelf")}</span>
        <strong lang="fr">{capitalize(ingredient.fr)}</strong>
      </p>
      {lang === "fr" && (
        <p className="muted" lang="nl">
          NL · {capitalize(ingredient.nl)}
        </p>
      )}
      {warnings.length > 0 && <p className="warning">⚠️ {t("product.warning", { list: warnings.map((a) => t(`allergen.${a}`)).join(", ") })}</p>}

      <button type="button" className="btn primary" onClick={() => navigate(withQuery(route, { ask: "1" }))}>
        <Icon name="chat" size={20} /> {t("product.ask")}
      </button>

      <div className="section-head">
        <h3>{t("product.shops")}</h3>
        <SampleBadge of="prices" />
      </div>
      <ul className="shop-rows">
        {shops.map((shop) => (
          <ShopRow key={shop} shop={shop} ingredient={ingredient} />
        ))}
        <li className="shop-row">
          <div className="shop-line">
            <ShopChip shop="carrefour" />
          </div>
          <div className="shop-links">
            <ExternalLink href={shopSearchUrl("carrefour", ingredient.fr)} icon="search" label={t("product.searchOn", { site: SHOP_DOMAINS.carrefour })}>
              {t("product.searchOn", { site: SHOP_DOMAINS.carrefour })}
            </ExternalLink>
          </div>
        </li>
      </ul>
      <p className="muted">{t("product.online")}</p>
    </Sheet>
  );
}
