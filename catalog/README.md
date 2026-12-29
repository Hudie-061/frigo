# Каталог: общий договор этапа 4

120 продуктов, цены Colruyt и Delhaize (Apify), акции Lidl (брошюры). Нет цены — «price unknown», выдуманных цен нет.

## Offer
`prices[id][shop]` = offer или массив offers (для Lidl: эта и следующая неделя).

    { price, size, unit, date, name, url, image,
      card: { price, until } | null,          // цена только с картой (Lidl Plus, карта Delhaize)
      promoFrom: "YYYY-MM-DD" | null, promoUntil: "YYYY-MM-DD" | null,
      step: 1 | 360 }                         // только у товаров на вес

- `price` — что платит любой человек без карты, евро, > 0. `card.price` никогда не попадает в `price`.
- `size` + `unit`: вся упаковка, `unit` только `g`, `ml` или `pc` (6 x 1 l = 6000 ml; цена за кг = 1000 g).
- `step` — товар на вес: `price` за кг (`size` 1000 g), а платят за купленные граммы. 1 — развес, больше — обычный вес упаковки. Такая стоимость приблизительная и показана с «≈».
- `date` — день, когда цену видели. `name` — название из магазина. `url`, `image` — https или null.
- Вне `promoFrom`…`promoUntil` offer не действует (границы включены).

## Файлы
- `src/data/ingredients.json` — 120 продуктов.
- `src/data/prices.json` — `{ "sample": false, "seedDate": "YYYY-MM-DD", "prices": {…} }`, встроен в приложение.
- `catalog/targets.json` — что обновлять: `{ "seedDate", "colruytPlaceId": 471, "targets": { id: { "colruyt": { "q", "pid", "size", "unit" }, "delhaize": {…}, "lidl": true|false } } }`.
  `q` — запрос, который возвращает товар; `pid` — номер товара из ссылки магазина; нет товара — нет ключа.
- `catalog/lidl/offers.json` — акции, прочитанные с брошюр глазами.

## Новые 50 id
shallots spring-onions ginger parsley basil celery cauliflower brussels-sprouts green-beans red-cabbage pumpkin sweet-potatoes fennel cherry-tomatoes oranges limes pears grapes strawberries blueberries
chicken-thighs minced-mix pork-chops beef-steak turkey-breast smoked-salmon chorizo
gouda goat-cheese ricotta mascarpone puff-pastry
couscous bulgur quinoa white-beans rice-noodles breadcrumbs sugar baking-powder sunflower-oil vinegar ketchup black-pepper salt cumin oregano almonds dark-chocolate frozen-peas
