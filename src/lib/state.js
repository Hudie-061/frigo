// App state and its reducer. Pure, so it can be tested and persisted as plain JSON.
import { swapMeal } from "./plan.js";

export const STATE_VERSION = 1;

export function initialState(lang = "en") {
  return {
    version: STATE_VERSION,
    lang,
    session: null, // { name, code }
    revoked: false, // signed out because the code stopped working
    onboarded: false,
    profile: {
      adults: 2,
      kids: 0,
      meals: ["dinner"],
      days: ["mon", "tue", "wed", "thu", "fri"],
      budget: 60,
      moods: [],
      diets: [],
      dislikes: [],
      allergies: [],
      appliances: ["hob", "oven"],
      shops: ["lidl", "colruyt", "delhaize"],
    },
    fridge: {},
    plan: [],
    extras: {},
    ticked: {},
    dismissed: {},
    basicsAsked: false, // the "Do you have the basics?" card has been answered
  };
}

/** What was saved on this device, filled up with anything newer versions added. */
export function restoreState(saved, lang) {
  const base = initialState(lang);
  if (!saved || saved.version !== STATE_VERSION) return base;
  // A session without a code comes from the old mock sign-in: sign in again, keep everything else.
  const session = saved.session?.code ? saved.session : null;
  return { ...base, ...saved, session, profile: { ...base.profile, ...saved.profile } };
}

export const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

const without = (object, ...keys) => {
  const copy = { ...object };
  for (const key of keys) delete copy[key];
  return copy;
};

const withItems = (fridge, ids) => ({ ...fridge, ...Object.fromEntries(ids.map((id) => [id, fridge[id] || {}])) });

const dropExtras = (extras, id) => Object.fromEntries(Object.entries(extras).filter(([, v]) => v.id !== id));

export function reducer(state, action) {
  switch (action.type) {
    case "load":
      return action.state;
    case "lang":
      return { ...state, lang: action.lang };
    case "signIn":
      return { ...state, session: action.session, revoked: false };
    case "signOut":
      return { ...state, session: null };
    // The two below answer a request, so they apply only if that session is still the current one.
    case "session/name":
      if (state.session?.code !== action.code || state.session.name !== action.was || action.name === action.was) return state;
      return { ...state, session: { ...state.session, name: action.name } };
    case "revoke": // everything else stays on the device
      if (state.session?.code !== action.code) return state;
      return { ...state, session: null, revoked: true };
    case "profile":
      return { ...state, profile: { ...state.profile, ...action.patch } };
    case "onboarded":
      return { ...state, onboarded: true };

    case "fridge/toggle":
      return {
        ...state,
        fridge: state.fridge[action.id] ? without(state.fridge, action.id) : { ...state.fridge, [action.id]: {} },
      };
    case "fridge/soon":
      return { ...state, fridge: { ...state.fridge, [action.id]: { soon: !state.fridge[action.id]?.soon } } };
    case "fridge/remove":
      return { ...state, fridge: without(state.fridge, ...action.ids) };
    case "fridge/add": // keeps what is already there as it is
      return { ...state, fridge: withItems(state.fridge, action.ids) };
    case "basics/asked":
      return { ...state, basicsAsked: true };

    case "plan":
      // A new plan brings back anything removed from the old list. Ticks stay: it may be bought.
      return { ...state, plan: action.plan, dismissed: {} };
    case "plan/swap":
      return { ...state, plan: swapMeal(state.plan, action.index, action.recipeId), dismissed: {} };

    case "list/add": {
      const extras = { ...state.extras };
      for (const line of action.lines) extras[`${action.source}:${line.id}`] = line;
      return { ...state, extras, dismissed: without(state.dismissed, ...action.lines.map((l) => l.id)) };
    }
    case "list/tick":
      return { ...state, ticked: { ...state.ticked, [action.id]: !state.ticked[action.id] } };
    case "list/remove":
      return {
        ...state,
        extras: dropExtras(state.extras, action.id),
        ticked: without(state.ticked, action.id),
        dismissed: { ...state.dismissed, [action.id]: true },
      };
    case "list/bought": // ticked items move into the fridge
      return {
        ...state,
        fridge: withItems(state.fridge, action.ids),
        extras: action.ids.reduce(dropExtras, state.extras),
        ticked: without(state.ticked, ...action.ids),
      };

    case "recipe/forget": {
      // A deleted idea leaves the week and the list. What is ticked is bought, so it stays.
      const extras = Object.entries(state.extras).filter(([key, line]) => key.split(":")[0] !== action.id || state.ticked[line.id]);
      return { ...state, plan: state.plan.filter((e) => e.recipeId !== action.id), extras: Object.fromEntries(extras) };
    }

    case "reset":
      return initialState(state.lang);
    default:
      return state;
  }
}
