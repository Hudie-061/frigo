// Is a recipe honest about what goes into it? Allergies, diets and the missing list all rely on
// the ingredient lines, so any food named in the title or steps must be on one of those lines.
import { ALLERGENS } from "./match.js";

const CHEESE = ["grated-cheese", "mozzarella", "parmesan", "feta", "gouda", "goat-cheese", "ricotta", "mascarpone"];
const MINCE = ["minced-beef", "minced-mix"];
const BEEF = ["minced-beef", "beef-steak", "minced-mix"];
const PORK = ["pork-chops", "bacon", "sausages", "ham", "chorizo", "minced-mix"];
const CHICKEN = ["chicken-breast", "chicken-thighs"];
const MEAT = [...new Set([...BEEF, ...PORK, ...CHICKEN, "turkey-breast"])];
const FISH = ["salmon", "cod", "tuna", "smoked-salmon"];
const TOMATO = ["tomatoes", "canned-tomatoes", "cherry-tomatoes", "tomato-paste"];
const OIL = ["olive-oil", "sunflower-oil"];
const BEANS = ["kidney-beans", "white-beans", "green-beans"];
const NUTS = ["walnuts", "almonds"];
const HERBS = ["parsley", "basil", "coriander", "oregano"];
const NOODLES = ["egg-noodles", "rice-noodles"];
const PASTA = ["pasta", "spaghetti"];
const CREAM = ["cream", "creme-fraiche", "mascarpone"];
const DOUGH = ["puff-pastry", "flour", "bread", "wraps"];

// [words, ids]: fine when at least one id is on the ingredient lines. The longest words win, so
// "coconut milk" is never read as milk. [] means food outside the catalogue; null means not food.
const WORDS = {
  en: [
    ["eggs?|egg yolks?|egg whites?|yolks?|omelettes?", ["eggs"]], ["egg noodles?", ["egg-noodles"]], ["rice noodles?", ["rice-noodles"]], ["noodles?", NOODLES],
    ["milk", ["milk"]], ["coconut milk|coconut cream|coconut", ["coconut-milk"]], ["(?:soy|soya|almond|oat|rice) (?:milk|drink)", []],
    ["bread|baguettes?", ["bread"]], ["breadcrumbs|crumbs", ["breadcrumbs", "bread"]],
    ["bananas?", ["bananas"]], ["apples?", ["apples"]], ["pears?", ["pears"]], ["grapes?", ["grapes"]], ["oranges?", ["oranges"]], ["limes?", ["limes"]], ["lemons?|lemony", ["lemons"]],
    ["strawberr(?:y|ies)", ["strawberries"]], ["blueberr(?:y|ies)", ["blueberries"]], ["berries", ["strawberries", "blueberries"]],
    ["chicken", CHICKEN], ["chicken stock|(?:vegetable |beef |fish )?(?:stock|broth)|stock cubes?|bouillon", ["stock-cubes"]],
    ["turkey", ["turkey-breast"]], ["minced beef|beef mince", MINCE], ["mince(?! (?:the |your )?(?:garlic|onions?|shallots?|ginger|parsley|coriander|basil|herbs))|minced meat", MINCE], ["beef", BEEF], ["steaks?", ["beef-steak", "salmon", "turkey-breast", "tofu", "cauliflower"]],
    ["pork", PORK], ["(?:pork )?chops", ["pork-chops"]], ["bacon|lardons?", ["bacon"]], ["sausages?", ["sausages"]], ["ham", ["ham"]], ["chorizo", ["chorizo"]], ["meat|meatballs?", MEAT],
    ["smoked salmon", ["smoked-salmon"]], ["salmon", ["salmon", "smoked-salmon"]], ["cod", ["cod"]], ["tuna", ["tuna"]], ["fish", FISH], ["prawns?|shrimps?", ["prawns"]], ["mussels?", ["mussels"]],
    ["cheese|cheesy", CHEESE], ["mozzarella", ["mozzarella"]], ["parmesan", ["parmesan"]], ["feta", ["feta"]], ["gouda", ["gouda"]], ["goat(?:'s)? cheese", ["goat-cheese"]], ["ricotta", ["ricotta"]], ["mascarpone", ["mascarpone"]],
    ["creamy", null], ["cream", [...CREAM, "coconut-milk"]], ["cr[eè]me fra[iî]che", ["creme-fraiche"]], ["yogh?urt", ["yogurt"]],
    ["butter|buttered|buttery", ["butter"]], ["peanut butter", ["peanut-butter"]], ["satay", ["peanut-butter"]], ["peanuts?|peanut sauce", ["peanut-butter"]],
    ["potato(?:es)?", ["potatoes"]], ["sweet potato(?:es)?", ["sweet-potatoes"]], ["onions?", ["onions"]], ["spring onions?|scallions?", ["spring-onions"]], ["shallots?", ["shallots"]], ["leeks?", ["leeks"]], ["garlic|garlicky", ["garlic"]],
    ["tomato(?:es)?|tomato sauce", TOMATO], ["cherry tomato(?:es)?", ["cherry-tomatoes"]], ["(?:canned|tinned|chopped) tomato(?:es)?", ["canned-tomatoes", "tomatoes"]], ["tomato (?:paste|pur[eé]e)", ["tomato-paste"]],
    ["carrots?", ["carrots"]], ["courgettes?|zucchinis?", ["courgette"]], ["broccoli", ["broccoli"]], ["cauliflower", ["cauliflower"]], ["spinach", ["spinach"]], ["mushrooms?", ["mushrooms"]], ["lettuce|salad leaves", ["lettuce"]],
    ["cucumbers?", ["cucumber"]], ["avocados?|guacamole", ["avocado"]], ["aubergines?|eggplants?", ["aubergine"]], ["chicory|endives?", ["chicory"]], ["celery", ["celery"]], ["fennel", ["fennel"]], ["(?:brussels )?sprouts", ["brussels-sprouts"]], ["(?:red )?cabbage", ["red-cabbage"]],
    ["pumpkin|squash|butternut", ["pumpkin"]], ["(?:red |yellow |green |bell |sweet )?peppers|(?:red|yellow|green|bell|sweet) pepper", ["peppers"]], ["pepper", ["black-pepper", "peppers"]], ["black pepper", ["black-pepper"]], ["chill?i(?:es)?(?: flakes)?", ["chilli"]],
    ["peas", ["frozen-peas"]], ["chickpeas?|hummus", ["chickpeas"]], ["kidney beans?", ["kidney-beans"]], ["white beans?", ["white-beans"]], ["green beans?", ["green-beans"]], ["beans?", BEANS], ["lentils?", ["lentils"]], ["(?:sweet)?corn", ["sweetcorn"]], ["olives?", ["olives"]],
    ["coriander|cilantro", ["coriander"]], ["parsley", ["parsley"]], ["basil", ["basil"]], ["oregano", ["oregano"]], ["herbs?", HERBS], ["ginger", ["ginger"]], ["cumin", ["cumin"]], ["paprika", ["paprika"]], ["curry(?: powder)?|curried", ["curry-powder"]],
    ["olive oil", ["olive-oil"]], ["sunflower oil", ["sunflower-oil"]], ["oil|oiled|oily", OIL], ["(?:sesame|coconut|peanut|walnut) oil", []], ["vinegar|vinaigrette", ["vinegar", "lemons"]], ["soy sauce|soya sauce", ["soy-sauce"]], ["mustard", ["mustard"]], ["mayonnaise|mayo", ["mayonnaise"]], ["ketchup", ["ketchup"]], ["pesto", ["pesto"]],
    ["honey", ["honey"]], ["sugar", ["sugar"]], ["flour", ["flour"]], ["baking powder", ["baking-powder"]], ["oats?|porridge", ["oats"]], ["rice", ["rice"]], ["risotto", ["rice"]], ["pasta", PASTA], ["spaghetti", ["spaghetti"]], ["couscous", ["couscous"]], ["bulgu?r", ["bulgur"]], ["quinoa", ["quinoa"]],
    ["wraps?|tortillas?", ["wraps"]], ["puff pastry|pastry", ["puff-pastry"]], ["dough|batter", [...DOUGH, "oats"]], ["(?:tea|table|dessert)spoons?(?: of)?|packed lunch(?:es)?|butter(?:ed)? knife", null], ["wrap (?:in|the|with|each|it|them|up|tightly)", null], ["roll and wrap", null], ["tofu", ["tofu"]], ["sesame(?: seeds?)?", ["sesame-seeds"]], ["walnuts?", ["walnuts"]], ["almonds?", ["almonds"]], ["nuts?|nutty", NUTS], ["chocolate", ["dark-chocolate"]], ["salt|salted|salty", ["salt"]], ["unsalted", null],
    ["wine|beer|cider|brandy|cognac|rum|vodka|whisky|sherry|port|sake|mirin|cashews?|hazelnuts?|pistachios?|pecans?|macadamias?|pine nuts?|chestnuts?|tahini|fish sauce|oyster sauce|hoisin|worcestershire(?: sauce)?|sriracha|tabasco|harissa|miso|crabs?|lobsters?|squid|calamari|octopus|clams?|oysters?|scallops?|anchov(?:y|ies)|sardines?|mackerel|trout|haddock|herring|surimi|tempeh|seitan|vanilla|cinnamon|turmeric|nutmeg|cloves of|thyme|rosemary|bay lea(?:f|ves)|sage|dill|mint|chives|tarragon|saffron|cardamom|garam masala|five.spice|corn ?flour|corn ?starch|yeast|gelatine?|margarine|lard|ghee|buttermilk|sour cream|cream cheese|cheddar|emmental|gruy[eè]re|comt[eé]|halloumi|brie|camembert|blue cheese|raisins?|sultanas?|dates|prunes?|figs?|capers?|gherkins?|pickles?|radish(?:es)?|turnips?|beetroots?|kale|asparagus|artichokes?|parsnips?|celeriac|rocket|arugula|watercress|bean sprouts|bok choy|pak choi|barley|semolina|polenta|gnocchi|rye|spelt|maple syrup|syrup|jam|coffee|lamb|veal|duck|rabbit|mango(?:es)?|pineapple|kiwis?|raspberr(?:y|ies)|cherries|peach(?:es)?|plums?|melon|lupins?", []],
    ["garlic cloves?|cloves of garlic|cloves? garlic", ["garlic"]],
  ],
  fr: [
    ["oeufs?|jaunes? d'oeufs?|blancs? d'oeufs?|omelettes?", ["eggs"]], ["nouilles aux oeufs", ["egg-noodles"]], ["(?:nouilles|vermicelles) de riz", ["rice-noodles"]], ["nouilles", NOODLES],
    ["lait", ["milk"]], ["(?:lait|crème|noix) de coco|coco", ["coconut-milk"]], ["(?:lait|boisson) (?:de soja|d'amandes?|d'avoine|de riz)", []],
    ["pains?|baguettes?|tartines?", ["bread"]], ["chapelure", ["breadcrumbs"]],
    ["bananes?", ["bananas"]], ["pommes?", ["apples"]], ["pommes? de terre|pommes (?:sautées|vapeur)", ["potatoes"]], ["poires?", ["pears"]], ["raisins?", ["grapes"]], ["raisins? secs?", []], ["oranges?", ["oranges"]], ["citrons? verts?", ["limes"]], ["citrons?|citronnée?s?", ["lemons"]],
    ["fraises?", ["strawberries"]], ["myrtilles?", ["blueberries"]],
    ["poulet", CHICKEN], ["bouillon(?: de (?:poulet|légumes|boeuf|volaille|poisson))?|cubes? de bouillon", ["stock-cubes"]],
    ["dinde", ["turkey-breast"]], ["boeuf", BEEF], ["(?:viande|boeuf|porc) hachée?|haché de boeuf|haché porc et boeuf|le haché|du haché", MINCE], ["steaks?", ["beef-steak", "tofu", "turkey-breast"]],
    ["porc", PORK], ["côtes de porc|côtes", ["pork-chops"]], ["côtes de céleri|branches? de céleri|céleri", ["celery"]], ["lardons?|bacon", ["bacon"]], ["saucisses?", ["sausages"]], ["jambon", ["ham"]], ["chorizo", ["chorizo"]], ["viandes?|boulettes?", [...MEAT, "chickpeas", "lentils"]],
    ["saumon fumé", ["smoked-salmon"]], ["saumon", ["salmon", "smoked-salmon"]], ["cabillaud", ["cod"]], ["thon", ["tuna"]], ["poissons?", FISH], ["crevettes?", ["prawns"]], ["moules", ["mussels"]], ["moules? (?:à|beurrée?s?|huilée?s?|individuels?)", null],
    ["fromages?", CHEESE], ["mozzarella", ["mozzarella"]], ["parmesan", ["parmesan"]], ["feta", ["feta"]], ["gouda", ["gouda"]], ["(?:fromages? de )?chèvre", ["goat-cheese"]], ["ricotta", ["ricotta"]], ["mascarpone", ["mascarpone"]],
    ["crème", [...CREAM, "coconut-milk"]], ["crème fraîche", ["creme-fraiche"]], ["yaourts?", ["yogurt"]],
    ["(?:noix de )?beurre|beurrée?s?|beurrez", ["butter"]], ["beurre de cacahuètes?", ["peanut-butter"]], ["cacahuètes?", ["peanut-butter"]],
    ["patates? douces?", ["sweet-potatoes"]], ["oignons?", ["onions"]], ["(?:jeunes?|petits?) oignons?(?: verts?)?|oignons? (?:nouveaux?|verts?)|cébettes?", ["spring-onions"]], ["échalotes?", ["shallots"]], ["poireaux?", ["leeks"]], ["ail|aillée?s?", ["garlic"]],
    ["tomates?|sauce tomate", TOMATO], ["tomates? cerises?", ["cherry-tomatoes"]], ["tomates concassées|tomates en (?:boîte|conserve)", ["canned-tomatoes"]], ["concentré(?: de tomates?)?", ["tomato-paste"]],
    ["carottes?", ["carrots"]], ["courgettes?", ["courgette"]], ["brocolis?", ["broccoli"]], ["choux?-fleurs?", ["cauliflower"]], ["épinards?", ["spinach"]], ["champignons?", ["mushrooms"]], ["laitue|feuilles de salade", ["lettuce"]],
    ["concombres?", ["cucumber"]], ["avocats?|guacamole", ["avocado"]], ["aubergines?", ["aubergine"]], ["chicons?|endives?", ["chicory"]], ["fenouils?", ["fennel"]], ["choux? de bruxelles", ["brussels-sprouts"]], ["choux? rouges?|chou", ["red-cabbage"]],
    ["potiron|courges?|butternut|potimarron", ["pumpkin"]], ["poivrons?", ["peppers"]], ["poivre|poivrez|poivrée?s?", ["black-pepper"]], ["piments?|pimentée?s?", ["chilli"]],
    ["petits pois", ["frozen-peas"]], ["pois chiches?|houmous", ["chickpeas"]], ["haricots rouges", ["kidney-beans"]], ["haricots blancs", ["white-beans"]], ["haricots verts", ["green-beans"]], ["haricots", BEANS], ["lentilles?", ["lentils"]], ["maïs", ["sweetcorn"]], ["olives?", ["olives"]],
    ["coriandre", ["coriander"]], ["persil", ["parsley"]], ["basilic", ["basil"]], ["origan", ["oregano"]], ["herbes", HERBS], ["gingembre", ["ginger"]], ["cumin", ["cumin"]], ["paprika", ["paprika"]], ["curry", ["curry-powder"]],
    ["huile d'olive", ["olive-oil"]], ["huile de tournesol", ["sunflower-oil"]], ["huile de (?:sésame|coco|noix|cacahuètes?|arachide)", []], ["huile|huilée?s?|huilez", OIL], ["vinaigre|vinaigrette", ["vinegar", "lemons"]], ["sauce (?:au )?soja", ["soy-sauce"]], ["soja", ["soy-sauce", "tofu"]], ["moutarde", ["mustard"]], ["mayonnaise|mayo", ["mayonnaise"]], ["ketchup", ["ketchup"]], ["pesto", ["pesto"]],
    ["miel", ["honey"]], ["sucre|sucrée?s?|sucrez", ["sugar"]], ["farine|farinez|farinée?s?", ["flour"]], ["levure(?: chimique)?", ["baking-powder"]], ["levure de (?:boulanger|boulangerie|bière)", []], ["(?:flocons d')?avoine", ["oats"]], ["riz|risotto", ["rice"]], ["pâtes", PASTA], ["spaghettis?", ["spaghetti"]], ["couscous|semoule", ["couscous"]], ["boulgour", ["bulgur"]], ["quinoa", ["quinoa"]],
    ["wraps?|tortillas?|galettes?", ["wraps", "chickpeas", "lentils", "oats", "potatoes", "courgette", "sweetcorn"]], ["pâte feuilletée", ["puff-pastry"]], ["pâte", [...DOUGH, "oats"]], ["(?:cuill[eè]res?|c\\.) à (?:café|soupe)|cuillerées? à (?:café|soupe)|boîtes? à tartines|tasses? à café", null], ["tofu", ["tofu"]], ["sésame", ["sesame-seeds"]], ["noix", NUTS], ["amandes?", ["almonds"]], ["chocolat", ["dark-chocolate"]], ["sel|salée?s?|salez", ["salt"]],
    ["vin|bière|cidre|cognac|rhum|vodka|whisky|xérès|porto|saké|mirin|noix de (?:cajou|pécan|macadamia)|noisettes?|pistaches?|pignons?|châtaignes?|marrons|tahini|nuoc-mâm|sauce (?:poisson|huître|worcestershire|hoisin)|sriracha|tabasco|harissa|miso|crabes?|homards?|calamars?|poulpes?|palourdes?|huîtres?|saint-jacques|anchois|sardines?|maquereaux?|truites?|hareng|surimi|tempeh|seitan|vanille|cannelle|curcuma|noix de muscade|muscade|clous? de girofle|thym|romarin|laurier|sauge|aneth|menthe|ciboulette|estragon|safran|cardamome|garam masala|maïzena|fécule|gélatine|margarine|saindoux|babeurre|crème aigre|cheddar|emmental|gruyère|comté|halloumi|brie|camembert|roquefort|bleu|dattes?|pruneaux?|figues?|câpres?|cornichons?|radis|navets?|betteraves?|chou frisé|asperges?|artichauts?|panais|céleri-rave|roquette|cresson|pousses de soja|orge|polenta|gnocchis?|seigle|épeautre|sirop(?: d'érable)?|confiture|café|agneau|veau|canard|lapin|mangues?|ananas|kiwis?|framboises?|cerises|pêches|prunes?|melons?|lupin", []],
  ],
};

const compile = (list) => list.map(([words, ids]) => [new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, "giu"), ids]);
const LEXICON = { en: compile(WORDS.en), fr: compile(WORDS.fr) };

/** Foods named in a text: [{ word, ids }]. ids is [] for food outside the catalogue. */
export function foodsIn(text, lang) {
  const clean = String(text).normalize("NFC").toLowerCase().replace(/œ/g, "oe").replace(/[’‘]/g, "'");
  const hits = [];
  for (const [pattern, ids] of LEXICON[lang]) for (const m of clean.matchAll(pattern)) hits.push({ word: m[0], ids, from: m.index, to: m.index + m[0].length });
  hits.sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
  const kept = [];
  for (const hit of hits) if (!kept.some((k) => hit.from < k.to && k.from < hit.to)) kept.push(hit);
  return kept.filter((h) => h.ids).map(({ word, ids }) => ({ word, ids }));
}

export const MEALS = ["lunch", "dinner", "lunchbox"];
export const MOODS = ["quick", "family", "comfort", "high-protein", "low-cal", "mediterranean", "asian"];
export const APPLIANCE_IDS = ["hob", "oven", "microwave", "airfryer", "blender", "processor", "slowcooker"];
export const TONES = ["cream", "amber", "tomato", "sun", "saffron", "cocoa", "sea", "leaf"];
const LANGS = ["en", "fr"];
// The most of one ingredient that makes sense for one portion.
const MOST = { g: 500, ml: 500, pc: 6, clove: 4, slice: 4, tbsp: 4, tsp: 4 };

const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const subset = (value, all) => Array.isArray(value) && value.every((v) => all.includes(v));

/** Every reason not to show this recipe. An empty list means it is fine. */
export function recipeProblems(recipe, byId) {
  const out = [];
  const add = (ok, problem) => ok || out.push(problem);
  if (!recipe || typeof recipe !== "object") return ["not a recipe"];
  add(LANGS.every((l) => text(recipe.title?.[l], 80)), "title");
  add(Number.isInteger(recipe.minutes) && recipe.minutes >= 5 && recipe.minutes <= 240, "minutes");
  add(Number.isInteger(recipe.servings) && recipe.servings >= 1 && recipe.servings <= 12, "servings");
  add(subset(recipe.meals, MEALS) && recipe.meals.length > 0, "meals");
  add(subset(recipe.moods, MOODS), "moods");
  add(subset(recipe.appliances, APPLIANCE_IDS), "appliances");
  add(text(recipe.art?.emoji, 16) && TONES.includes(recipe.art?.tone), "art");
  const steps = LANGS.map((l) => recipe.steps?.[l]);
  add(steps.every((s) => Array.isArray(s) && s.length >= 2 && s.length <= 10 && s.every((x) => text(x, 400))) && steps[0].length === steps[1].length, "steps");
  const lines = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  add(lines.length >= 2 && lines.length <= 16, "ingredients");
  const ids = new Set(lines.map((l) => l?.id));
  add(ids.size === lines.length, "ingredient twice");
  for (const line of lines) {
    const known = Object.hasOwn(byId, line?.id) ? byId[line.id] : null;
    if (!known) out.push(`unknown ingredient: ${line?.id}`);
    else if (line.unit !== known.unit) out.push(`unit of ${line.id}: ${line.unit}, not ${known.unit}`);
    else if (!(typeof line.qty === "number" && line.qty > 0 && line.qty <= MOST[line.unit] * (recipe.servings || 1))) out.push(`amount of ${line.id}`);
    else if (!known.allergens.every((a) => ALLERGENS.includes(a))) out.push(`allergens of ${line.id}`);
  }
  if (out.length) return out;
  for (const lang of LANGS) {
    for (const part of [recipe.title[lang], ...recipe.steps[lang]]) {
      for (const { word, ids: any } of foodsIn(part, lang)) if (!any.some((id) => ids.has(id))) out.push(`not on the ingredient list (${lang}): ${word}`);
    }
  }
  return [...new Set(out)];
}

/** Listed ingredients that no step mentions, per language. For our own recipes, which must be tidy. */
export function unusedIngredients(recipe) {
  return LANGS.flatMap((lang) => {
    const named = new Set(recipe.steps[lang].flatMap((s) => foodsIn(s, lang).flatMap((f) => f.ids)));
    return recipe.ingredients.filter((l) => !named.has(l.id)).map((l) => `${lang}: ${l.id}`);
  });
}
