// What was asked at each shop. One Colruyt run per query; Delhaize takes many terms per run.
// A query is "words" (default number of results) or ["words", number].
// The pid tests check whether a product number as the query returns exactly that product.

const COLRUYT_DEFAULT = 4;
const DELHAIZE_DEFAULT = 5;

// id: [Colruyt query, Delhaize query]. null = a good product is already in probe/prices/data.
const MAIN = {
  eggs: ["oeufs", null],
  milk: ["lait demi-écrémé", null],
  bread: [["pain blanc coupé", 5], ["pain coupé", 6]],
  bananas: ["bananes", "bananes"],
  "chicken-breast": [["filets de poulet", 8], ["filets de poulet frais", 7]],
  apples: ["pommes jonagold", "pommes jonagold"],
  "grated-cheese": [["fromage râpé", 5], "emmental râpé"],
  potatoes: [["pommes de terre", 5], null],
  onions: ["oignons jaunes", null],
  tomatoes: [["tomates grappe", 5], "tomates grappe"],
  yogurt: [["yaourt nature", 5], "yaourt nature"],
  rice: ["riz basmati", null],
  pasta: ["penne", "penne"],
  spaghetti: ["spaghetti", null],
  "minced-beef": [["haché pur boeuf", 6], ["haché pur boeuf", 7]],
  butter: ["beurre de laiterie", null],
  bacon: [["lardons", 5], "lardons fumés"],
  garlic: [["ail", 6], ["ail blanc", 6]],
  carrots: [["carottes", 5], "carottes"],
  lemons: ["citrons", "citrons"],
  "olive-oil": ["huile d'olive vierge extra", "huile d'olive vierge extra"],
  peppers: [["poivrons", 5], "poivrons"],
  courgette: ["courgette", "courgette"],
  broccoli: ["brocoli", "brocoli"],
  spinach: [["épinards frais", 5], "épinards frais"],
  mushrooms: ["champignons de paris", "champignons blancs"],
  leeks: ["poireaux", "poireaux"],
  lettuce: [["laitue", 5], "laitue"],
  cucumber: ["concombre", "concombre"],
  avocado: [["avocat", 5], "avocat"],
  chilli: [["piment", 5], "piment rouge"],
  aubergine: ["aubergine", "aubergine"],
  coriander: [["coriandre fraîche", 6], "coriandre fraîche"],
  chicory: ["chicons", "chicons"],
  sausages: [["saucisses", 6], ["saucisses", 7]],
  ham: [["jambon cuit", 5], "jambon cuit"],
  salmon: [["pavé de saumon", 5], "pavé de saumon"],
  cod: [["cabillaud", 6], ["filet de cabillaud", 6]],
  prawns: [["crevettes", 6], "crevettes décortiquées"],
  mussels: [["moules", 6], ["moules", 6]],
  tuna: ["thon au naturel", "thon au naturel"],
  cream: [["crème culinaire", 5], "crème culinaire"],
  "creme-fraiche": [["crème fraîche", 5], "crème fraîche épaisse"],
  mozzarella: ["mozzarella", "mozzarella"],
  parmesan: [["parmesan", 5], "parmigiano reggiano"],
  feta: ["feta", "feta"],
  tofu: ["tofu nature", "tofu nature"],
  pesto: ["pesto verde", "pesto basilic"],
  wraps: ["wraps", "wraps"],
  "egg-noodles": [["nouilles aux oeufs", 5], "nouilles aux oeufs"],
  flour: ["farine de froment", "farine de froment"],
  oats: ["flocons d'avoine", "flocons d'avoine"],
  "canned-tomatoes": ["tomates concassées", "tomates concassées"],
  "tomato-paste": ["concentré de tomates", "concentré de tomates"],
  chickpeas: ["pois chiches", "pois chiches"],
  "kidney-beans": ["haricots rouges", "haricots rouges"],
  lentils: [["lentilles", 5], "lentilles"],
  sweetcorn: [["maïs doux", 4], "maïs doux"],
  "coconut-milk": ["lait de coco", "lait de coco"],
  olives: [["olives", 5], "olives dénoyautées"],
  "stock-cubes": ["bouillon cubes", "bouillon cubes"],
  "soy-sauce": ["sauce soja", "sauce soja"],
  mustard: ["moutarde", "moutarde"],
  mayonnaise: ["mayonnaise", "mayonnaise"],
  honey: ["miel", "miel"],
  "peanut-butter": ["beurre de cacahuètes", "beurre de cacahuètes"],
  walnuts: ["cerneaux de noix", "cerneaux de noix"],
  "sesame-seeds": ["graines de sésame", "graines de sésame"],
  "curry-powder": ["curry en poudre", "curry en poudre"],
  paprika: [["paprika en poudre", 5], "paprika en poudre"],
  shallots: ["échalotes", "échalotes"],
  "spring-onions": ["oignons jeunes", null],
  ginger: [["gingembre", 5], "gingembre frais"],
  parsley: [["persil", 6], "persil frais"],
  basil: [["basilic", 6], "basilic frais"],
  celery: [["céleri blanc", 5], "céleri blanc"],
  cauliflower: ["chou-fleur", "chou-fleur"],
  "brussels-sprouts": ["choux de bruxelles", "choux de bruxelles"],
  "green-beans": [["haricots princesses", 6], "haricots princesses"],
  "red-cabbage": [["chou rouge", 5], "chou rouge"],
  pumpkin: [["potiron", 5], "potiron"],
  "sweet-potatoes": ["patates douces", "patates douces"],
  fennel: ["fenouil", "fenouil"],
  "cherry-tomatoes": ["tomates cerises", null],
  oranges: [["oranges", 5], "oranges"],
  limes: [["citron vert", 5], "citron vert"],
  pears: [["poires", 5], "poires conférence"],
  grapes: [["raisins blancs", 5], "raisins blancs"],
  strawberries: [["fraises", 5], "fraises"],
  blueberries: [["myrtilles", 5], "myrtilles"],
  "chicken-thighs": [["cuisses de poulet", 6], "cuisses de poulet"],
  "minced-mix": [["haché porc-boeuf", 5], "haché porc boeuf"],
  "pork-chops": [["côtes de porc", 5], "côtes de porc"],
  "beef-steak": [["steak de boeuf", 6], ["steak de boeuf", 7]],
  "turkey-breast": [["filet de dinde", 6], ["filet de dinde", 7]],
  "smoked-salmon": ["saumon fumé", "saumon fumé"],
  chorizo: [["chorizo", 5], "chorizo"],
  gouda: [["gouda", 5], "gouda jeune"],
  "goat-cheese": [["fromage de chèvre", 5], "fromage de chèvre"],
  ricotta: ["ricotta", "ricotta"],
  mascarpone: ["mascarpone", "mascarpone"],
  "puff-pastry": ["pâte feuilletée", "pâte feuilletée"],
  couscous: ["couscous", "couscous"],
  bulgur: ["boulgour", "boulgour"],
  quinoa: ["quinoa", "quinoa"],
  "white-beans": [["haricots blancs", 5], "haricots blancs"],
  "rice-noodles": [["nouilles de riz", 5], "nouilles de riz"],
  breadcrumbs: ["chapelure", "chapelure"],
  sugar: ["sucre fin", "sucre fin"],
  "baking-powder": ["levure chimique", "levure chimique"],
  "sunflower-oil": ["huile de tournesol", "huile de tournesol"],
  vinegar: ["vinaigre", "vinaigre"],
  ketchup: ["ketchup", "tomato ketchup"],
  "black-pepper": ["poivre noir moulu", "poivre noir moulu"],
  salt: ["sel fin", "sel fin"],
  cumin: ["cumin", "cumin moulu"],
  oregano: ["origan", "origan"],
  almonds: [["amandes", 5], "amandes"],
  "dark-chocolate": [["chocolat noir", 5], "chocolat noir"],
  "frozen-peas": [["petits pois surgelés", 5], "petits pois surgelés"],
};

const norm = (q, fallback) => (Array.isArray(q) ? q : [q, fallback]);

export function colruytRuns(queries, suffix = "") {
  return Object.entries(queries).map(([id, query]) => {
    const [q, max] = norm(query, COLRUYT_DEFAULT);
    return { key: `colruyt-${id}${suffix}`, shop: "colruyt", ids: [id], q, max };
  });
}

/** Delhaize terms with the same number of results share a run, at most 40 terms per run. */
export function delhaizeRuns(queries, name) {
  const groups = new Map();
  for (const [id, query] of Object.entries(queries)) {
    const [q, max] = norm(query, DELHAIZE_DEFAULT);
    if (!groups.has(max)) groups.set(max, []);
    groups.get(max).push({ id, q });
  }
  return [...groups].flatMap(([max, list]) => {
    const runs = [];
    for (let i = 0; i < list.length; i += 40) {
      const part = list.slice(i, i + 40);
      runs.push({
        key: `delhaize-${name}-${max}-${i / 40 + 1}`, shop: "delhaize",
        ids: part.map((p) => p.id), terms: part.map((p) => p.q), max,
      });
    }
    return runs;
  });
}

const RETRY_COLRUYT = {
  "chicken-breast": ["filet de poulet frais", 8],
  "minced-beef": ["haché boeuf", 6],
  courgette: ["courgettes", 6],
  "creme-fraiche": ["crème épaisse", 5],
  "green-beans": ["haricots verts frais", 6],
  "sesame-seeds": ["sésame", 6],
  "chicken-thighs": ["hauts de cuisse de poulet", 4],
  tofu: ["tofu", 5],
};

const RETRY_DELHAIZE = {
  "chicken-breast": "filets de poulet",
  parsley: "persil plat",
  basil: "basilic en pot",
  paprika: "paprika moulu",
  flour: "farine de blé",
  "turkey-breast": "escalope de dinde",
  tomatoes: "tomates rondes",
  "green-beans": "haricots verts frais",
  "sweet-potatoes": "patate douce",
  garlic: "ail frais",
  bread: "pain blanc",
  "goat-cheese": "bûche de chèvre",
  vinegar: "vinaigre d'alcool",
  chilli: "piments frais",
  tofu: "tofu",
  sausages: "chipolata porc",
  pesto: "pesto verde",
};

const column = (i) => Object.fromEntries(Object.entries(MAIN).filter(([, v]) => v[i] !== null).map(([id, v]) => [id, v[i]]));

export const ROUNDS = {
  // 29800 is "tomates extra" at Colruyt; the two Delhaize terms are the same milk, with and without the letter.
  pidtest: [
    { key: "colruyt-pidtest", shop: "colruyt", ids: [], q: "29800", max: 3 },
    { key: "delhaize-pidtest", shop: "delhaize", ids: [], terms: ["S2018032200041900099", "F1981081800104400000"], max: 3 },
  ],
  main: [...delhaizeRuns(column(1), "main"), ...colruytRuns(column(0))],
  // Second, better queries where the first had no honest match. Colruyt runs first: its caps are larger.
  retryc: colruytRuns(RETRY_COLRUYT, ".2"),
  retryd: delhaizeRuns(RETRY_DELHAIZE, "retry"),
  last: delhaizeRuns({ "chicken-breast": ["blanc de poulet", 8], "sweet-potatoes": ["patates douces bio", 8], "minced-mix": ["haché porc et boeuf", 8] }, "last"),
};
