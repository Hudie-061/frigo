// Outgoing links. Colruyt and Delhaize have a search address that works (checked in a browser on
// 2026-12-29). The others go through a Google search of the shop's site. An offer's own url comes first.
export const SHOP_DOMAINS = {
  lidl: "lidl.be",
  colruyt: "colruyt.be",
  delhaize: "delhaize.be",
  carrefour: "carrefour.be",
};

const SHOP_SEARCH = {
  colruyt: "https://www.colruyt.be/fr/produits?searchTerm=",
  delhaize: "https://www.delhaize.be/fr/shop/search?q=",
};

export const shopSearchUrl = (shop, frenchName) =>
  SHOP_SEARCH[shop]
    ? SHOP_SEARCH[shop] + encodeURIComponent(frenchName)
    : `https://www.google.com/search?q=${encodeURIComponent(`site:${SHOP_DOMAINS[shop]} ${frenchName}`)}`;

export const nearestShopUrl = (shopName) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shopName} near Brussels`)}`;
