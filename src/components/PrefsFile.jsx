// "Your preferences file" on Profile: save it to the phone, or load one back.
import { useRef, useState } from "react";
import { useI18n } from "../i18n/index.jsx";
import { copyText } from "../lib/clipboard.js";
import { buildPrefsFile, deliverFile, longDate, MAX_BYTES, nextProfile, parsePrefs, profileRows, RULES, undoActions } from "../lib/prefsFile.js";
import { useCatalog, useStore } from "../lib/store.jsx";
import { Sheet } from "./Sheet.jsx";
import { useToast } from "./Toast.jsx";

const ACCEPT = ".md,.markdown,.txt,text/markdown,text/plain";
// A rule in the file -> its row on Profile, which is also the name of its edit screen.
const ROW = { allergies: "allergies", diets: "diet", dislikes: "dislikes" };

// Kept outside the component: opening one setting to check it must not lose the others.
let remembered = [];

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // the phone may read it a while after the tap
}

function ProblemList({ problems }) {
  const { t } = useI18n();
  return (
    <ul>
      {problems.map(({ field, values }) => (
        <li key={field}>
          <a className="prefs-link" href={`#/edit/${ROW[field]}`}>
            {t("profile.file.doc.line", { label: t(`profile.${ROW[field]}`), value: values.join(", ") || t("profile.file.missing") })}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Confirm({ incoming, onCancel, onReplace }) {
  const { t, lang } = useI18n();
  const { state } = useStore();
  const { byId } = useCatalog();
  const [fridgeToo, setFridgeToo] = useState(() => Object.keys(state.fridge).length === 0);

  const next = nextProfile(state.profile, incoming);
  const now = profileRows(state.profile, lang, byId);
  const after = profileRows(next, lang, byId);
  const value = (rows, key) => rows.find((row) => row.key === key).value;
  const lost = state.profile.allergies.filter((a) => !next.allergies.includes(a));

  return (
    <Sheet title={t("profile.file.sheetTitle")} onClose={onCancel}>
      <p className="muted">{incoming.saved ? t("profile.file.savedOn", { date: longDate(incoming.saved, lang) }) : t("profile.file.noDate")}</p>
      {incoming.problems.length > 0 && (
        <div className="warning prefs-words" role="alert">
          <p>{t("profile.file.problems")}</p>
          <ul>
            {incoming.problems.map(({ field, values }) => (
              <li key={field}>{t("profile.file.doc.line", { label: t(`profile.${ROW[field]}`), value: values.join(", ") || t("profile.file.missing") })}</li>
            ))}
          </ul>
        </div>
      )}
      <p>{t("profile.file.replaced")}</p>
      <dl className="prefs-words prefs-compare">
        {RULES.map((field) => (
          <div key={field}>
            <dt>{t(`profile.${ROW[field]}`)}</dt>
            <dd>{t("profile.file.doc.line", { label: t("profile.file.now"), value: value(now, ROW[field]) })}</dd>
            <dd>{t("profile.file.doc.line", { label: t("profile.file.after"), value: value(after, ROW[field]) })}</dd>
          </div>
        ))}
      </dl>
      {lost.length > 0 && (
        <p className="warning" role="alert">
          {t("profile.file.losing", { list: lost.map((a) => t(`allergen.${a}`)).join(", ") })}
        </p>
      )}
      {incoming.fridge ? (
        <>
          <p>{t("profile.file.fridgeCount", { count: Object.keys(incoming.fridge).length })}</p>
          <label className="check-row">
            <input type="checkbox" checked={fridgeToo} onChange={(e) => setFridgeToo(e.target.checked)} />
            <span>{t("profile.file.fridgeToo")}</span>
          </label>
        </>
      ) : (
        <p className="muted">{t("profile.file.noFridge")}</p>
      )}
      <button type="button" className="btn primary" onClick={() => onReplace(next, fridgeToo && incoming.fridge)}>
        {t("profile.file.replace")}
      </button>
      <button type="button" className="btn outline" onClick={onCancel}>
        {t("common.cancel")}
      </button>
    </Sheet>
  );
}

/** On Profile: save and load. On a new phone's first question (`onLoaded`): only a way to load. */
export function PrefsFile({ onLoaded = null }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const { byId } = useCatalog();
  const toast = useToast();
  const input = useRef(null);
  const [error, setError] = useState(null);
  const [pasted, setPasted] = useState(null); // null: the paste sheet is closed
  const [incoming, setIncoming] = useState(null);
  const [toCheck, setToCheck] = useState(remembered);

  const check = (problems) => {
    remembered = problems;
    setToCheck(problems);
  };

  function save() {
    setError(null);
    const env = {
      nav: navigator,
      coarse: matchMedia("(pointer: coarse)").matches,
      File,
      download,
      copy: copyText,
    };
    deliverFile(buildPrefsFile(state, byId), env).then((result) => {
      if (result === "failed") setError("failed");
      else if (result !== "cancelled") toast(t(`profile.file.${result}`));
    });
  }

  function read(text) {
    const parsed = parsePrefs(text, byId);
    if (!parsed.ok) return setError(`error.${parsed.error}`);
    setError(null);
    setPasted(null);
    setIncoming(parsed);
  }

  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) return setError("error.tooBig");
    try {
      read(await file.text());
    } catch {
      setError("error.unreadable");
    }
  }

  function replace(profile, fridge) {
    const before = { profile: state.profile, fridge: state.fridge };
    const after = { profile, fridge: fridge || state.fridge };
    dispatch({ type: "load", state: { ...state, ...after } });
    check(incoming.problems);
    setIncoming(null);
    if (onLoaded) {
      toast(t("profile.file.loaded"));
      return onLoaded(incoming.problems);
    }
    toast(t("profile.file.loaded"), {
      label: t("profile.file.undo"),
      onClick: () => {
        undoActions(before, after).forEach(dispatch);
        check([]);
      },
    });
  }

  const alert = error && (
    <p className="field-error" role="alert">
      {t(`profile.file.${error}`)}
    </p>
  );

  return (
    <section className="group">
      {onLoaded ? <p className="muted center">{t("profile.file.haveOne")}</p> : <h2>{t("profile.file.title")}</h2>}
      {!onLoaded && toCheck.length > 0 && (
        <div className="warning prefs-words">
          <p>{t("profile.file.check")}</p>
          <ProblemList problems={toCheck} />
          <button type="button" className="btn outline small" onClick={() => check([])}>
            {t("profile.file.checked")}
          </button>
        </div>
      )}
      {!onLoaded && (
        <button type="button" className="btn outline" onClick={save}>
          {t("profile.file.save")}
        </button>
      )}
      <button type="button" className="btn outline" onClick={() => input.current.click()}>
        {t("profile.file.load")}
      </button>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={pick} />
      <button
        type="button"
        className="link-btn"
        onClick={() => {
          setError(null);
          setPasted("");
        }}
      >
        {t("profile.file.paste")}
      </button>
      {pasted === null && alert}
      {!onLoaded && <p className="muted">{t("profile.file.hint")}</p>}

      {pasted !== null && (
        <Sheet
          title={t("profile.file.pasteTitle")}
          onClose={() => {
            setError(null);
            setPasted(null);
          }}
        >
          <label className="field">
            <span className="field-label">{t("profile.file.pasteLabel")}</span>
            <textarea className="prefs-paste" value={pasted} onChange={(e) => setPasted(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
          {alert}
          <button type="button" className="btn primary" disabled={!pasted.trim()} onClick={() => read(pasted)}>
            {t("profile.file.read")}
          </button>
        </Sheet>
      )}

      {incoming && <Confirm incoming={incoming} onCancel={() => setIncoming(null)} onReplace={replace} />}
    </section>
  );
}
