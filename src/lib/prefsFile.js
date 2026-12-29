// Preferences as a Markdown file the person keeps: written for people on top, read back from the
// JSON block at the bottom. The access code and the name are never put in it.
import { APPLIANCES } from "../components/art/Kitchen.jsx";
import en from "../i18n/en.js";
import { translate } from "../i18n/translate.js";
import { SHOP_NAMES, SHOPS } from "./basket.js";
import { formatDate, formatMoney } from "./format.js";
import { capitalize } from "./french.js";
import { ALLERGENS, DIETS } from "./match.js";
import { isoDate, WEEKDAYS } from "./plan.js";

export const FILE_VERSION = 1;
export const MAX_BYTES = 200 * 1024;

// The same choices and limits as the onboarding steps.
export const MEALS = ["lunch", "dinner", "lunchbox", "mealprep"];
export const MOODS = ["quick", "low-cal", "family", "comfort", "high-protein", "mediterranean", "asian"];
export const RANGES = { adults: [1, 8], kids: [0, 6], budget: [25, 130] };

/** Allergies, diet and "won't eat" keep food away, so nothing in them is ever dropped quietly. */
export const RULES = ["allergies", "diets", "dislikes"];

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const unique = (list) => [...new Set(list)];

const fridgeEntry = (v) => (typeof v?.soon === "boolean" ? { soon: v.soon } : {});

/* ---- Writing ---- */

/** Every preference with its human name, for the file and for the question before loading. */
export function profileRows(p, lang, byId) {
  const t = (key, vars) => translate(lang, key, vars);
  const join = (list, empty = "profile.none") => (list.length ? list.join(", ") : t(empty));
  const food = (id) => (Object.hasOwn(byId, id) ? (lang === "fr" ? capitalize(byId[id].fr) : byId[id].en) : id);
  const dislike = (key) => (key.startsWith("group:") ? t(`group.${key.slice(6)}`) : food(key));
  const pick = (all, chosen) => all.filter((x) => chosen.includes(x)); // the same order as on screen
  const values = {
    household: [t("building.adults", { count: p.adults }), t("building.kids", { count: p.kids })].join(" · "),
    meals: join(pick(MEALS, p.meals).map((m) => t(`onb.meals.${m}`))),
    days: join(pick(WEEKDAYS, p.days).map((d) => t(`day.${d}.long`))),
    budget: formatMoney(p.budget, lang, { decimals: 0 }),
    mood: join(p.moods.map((m) => t(`mood.${m}`)), "profile.noneFeminine"),
    diet: p.diets.length ? join(p.diets.map((d) => t(`diet.${d}`))) : t("diet.none"),
    dislikes: join(p.dislikes.map(dislike)),
    allergies: join(p.allergies.map((a) => t(`allergen.${a}`)), "profile.noneFeminine"),
    appliances: join(pick(APPLIANCES, p.appliances).map((a) => t(`appliance.${a}`))),
    shops: join(p.shops.map((s) => SHOP_NAMES[s] || s)),
  };
  return Object.entries(values).map(([key, value]) => ({ key, label: t(`profile.${key}`), value }));
}

export const longDate = (iso, lang) => formatDate(iso, lang, { day: "numeric", month: "long", year: "numeric" });

/** Takes the whole app state and picks what goes in, field by field. */
export function buildPrefsFile({ lang, profile: p, fridge }, byId, today = new Date()) {
  const t = (key, vars) => translate(lang, key, vars);
  const saved = isoDate(today);
  const data = {
    app: "frigo",
    version: FILE_VERSION,
    saved,
    lang,
    profile: {
      adults: p.adults,
      kids: p.kids,
      meals: p.meals,
      days: p.days,
      budget: p.budget,
      moods: p.moods,
      diets: p.diets,
      dislikes: p.dislikes,
      allergies: p.allergies,
      appliances: p.appliances,
      shops: p.shops,
    },
    fridge: Object.fromEntries(Object.entries(fridge).map(([id, v]) => [id, fridgeEntry(v)])),
  };
  const line = (label, value) => `- ${t("profile.file.doc.line", { label, value })}`;
  const food = Object.entries(data.fridge)
    .filter(([id]) => Object.hasOwn(byId, id))
    .map(([id, v]) => `- ${lang === "fr" ? capitalize(byId[id].fr) : byId[id].en}${v.soon ? ` (${t("fridge.soon")})` : ""}`);

  const text = [
    `# ${t("profile.file.doc.heading")}`,
    "",
    t("profile.file.savedOn", { date: longDate(saved, lang) }),
    "",
    ...profileRows(data.profile, lang, byId).map((row) => line(row.label, row.value)),
    "",
    `## ${t("profile.file.doc.fridge")}`,
    "",
    ...(food.length ? food : [t("profile.file.doc.empty")]),
    "",
    t("profile.file.doc.note"),
    "",
    "```json",
    JSON.stringify(data, null, 2),
    "```",
    "",
  ].join("\n");

  return { name: `frigo-preferences-${saved}.md`, text };
}

/* ---- Reading ---- */

/** The last ```json block. Read line by line, so no input can make it slow. */
function jsonBlock(text) {
  let open = null;
  let block = null;
  for (const line of text.split("\n")) {
    const mark = line.trim();
    if (open === null) {
      if (/^```[ \t]*json$/i.test(mark)) open = [];
    } else if (mark.startsWith("```")) {
      block = open.join("\n");
      open = null;
    } else open.push(line);
  }
  return { block, cutOff: open !== null };
}

const shown = (v) => {
  if (Array.isArray(v)) return "[…]";
  if (isObject(v)) return "{…}";
  const text = String(v);
  return text.length > 30 ? `${text.slice(0, 30)}…` : text;
};

/** The known values of a rule, and whatever could not be understood. */
function readRule(raw, known) {
  if (!Array.isArray(raw)) return { values: [], bad: raw === undefined ? [] : [shown(raw)], ok: false };
  const good = (v) => typeof v === "string" && known(v);
  const bad = unique(raw.filter((v) => !good(v)).map(shown));
  return { values: unique(raw.filter(good)), bad: bad.length > 5 ? [...bad.slice(0, 5), "…"] : bad, ok: !bad.length };
}

const readInt = (v, [min, max]) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);
const readList = (v, allowed) => (Array.isArray(v) ? unique(v.filter((x) => allowed.includes(x))) : undefined);
const atLeastOne = (list) => (list?.length ? list : undefined);

function validDate(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d)) === v ? v : null;
}

const fail = (error) => ({ ok: false, error });

/**
 * Nothing from the file is used as it is: each field is rebuilt from the values the app knows.
 * `profile` holds only the fields that could be read; `problems` the rules that need a look.
 */
export function parsePrefs(input, byId) {
  if (typeof input !== "string") return fail("empty");
  if (new TextEncoder().encode(input).length > MAX_BYTES) return fail("tooBig");
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) return fail("empty");

  const { block, cutOff } = jsonBlock(text);
  if (cutOff) return fail("damaged");
  const source = block ?? (text.startsWith("{") ? text : null);
  if (source === null) return fail("notFound");

  let data;
  try {
    data = JSON.parse(source);
  } catch {
    return fail("damaged");
  }
  if (!isObject(data) || data.app !== "frigo") return fail("wrongApp");
  if (!Number.isInteger(data.version) || data.version < 1) return fail("damaged");
  if (data.version > FILE_VERSION) return fail("newer");

  const raw = data.profile;
  if (!isObject(raw) || raw.allergies === undefined || raw.allergies === null) return fail("noProfile");

  const rules = {
    allergies: readRule(raw.allergies, (v) => ALLERGENS.includes(v)),
    diets: readRule(raw.diets, (v) => Object.hasOwn(DIETS, v)),
    dislikes: readRule(raw.dislikes, (v) => (v.startsWith("group:") ? Object.hasOwn(en.group, v.slice(6)) : Object.hasOwn(byId, v))),
  };
  const others = {
    adults: readInt(raw.adults, RANGES.adults),
    kids: readInt(raw.kids, RANGES.kids),
    meals: atLeastOne(readList(raw.meals, MEALS)),
    days: atLeastOne(readList(raw.days, WEEKDAYS)),
    budget: readInt(raw.budget, RANGES.budget),
    moods: readList(raw.moods, MOODS),
    appliances: readList(raw.appliances, APPLIANCES),
    shops: atLeastOne(readList(raw.shops, SHOPS)),
  };

  return {
    ok: true,
    saved: validDate(data.saved),
    profile: {
      ...Object.fromEntries(Object.entries(others).filter(([, v]) => v !== undefined)),
      ...Object.fromEntries(RULES.map((field) => [field, rules[field].values])),
    },
    fridge: isObject(data.fridge)
      ? Object.fromEntries(
          Object.keys(data.fridge)
            .filter((id) => Object.hasOwn(byId, id))
            .map((id) => [id, fridgeEntry(data.fridge[id])])
        )
      : null,
    problems: RULES.filter((field) => !rules[field].ok).map((field) => ({ field, values: rules[field].bad })),
  };
}

/** The profile after loading. A rule that was not fully understood keeps what is set now as well. */
export function nextProfile(current, parsed) {
  const next = { ...current, ...parsed.profile };
  for (const { field } of parsed.problems) next[field] = unique([...current[field], ...parsed.profile[field]]);
  return next;
}

/**
 * Store actions that put the profile (and the fridge, if it was replaced) back. They touch nothing
 * else, so a tick on the list made in the meantime stays.
 */
export function undoActions(before, after) {
  const actions = [{ type: "profile", patch: before.profile }];
  if (after.fridge === before.fridge) return actions;
  actions.push({ type: "fridge/remove", ids: Object.keys({ ...after.fridge, ...before.fridge }) });
  for (const [id, v] of Object.entries(before.fridge)) {
    actions.push({ type: "fridge/toggle", id });
    if (v.soon) actions.push({ type: "fridge/soon", id });
  }
  return actions;
}

/* ---- Handing the file over ---- */

/**
 * Share sheet on phones, otherwise a download, otherwise the clipboard. Call it straight from the
 * tap: nothing is awaited before navigator.share.
 * Returns "shared", "cancelled", "downloaded", "copied" or "failed".
 */
export async function deliverFile({ name, text }, { nav, coarse, File, download, copy }) {
  if (coarse && nav.share && nav.canShare) {
    // Some share sheets refuse Markdown but take the same content as a text file.
    const kinds = [
      [name, "text/markdown"],
      [name.replace(/\.md$/, ".txt"), "text/plain"],
    ];
    for (const [fileName, type] of kinds) {
      try {
        const files = [new File([text], fileName, { type })];
        if (!nav.canShare({ files })) continue;
        await nav.share({ files });
        return "shared";
      } catch (e) {
        if (e?.name === "AbortError") return "cancelled";
      }
    }
  }
  try {
    download(name, text);
    return "downloaded";
  } catch {
    // Copying is what is left.
  }
  try {
    await copy(text);
    return "copied";
  } catch {
    return "failed";
  }
}
