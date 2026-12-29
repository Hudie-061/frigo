import { useRef, useState } from "react";
import { LangSwitch } from "../components/LangSwitch.jsx";
import { Logo } from "../components/Logo.jsx";
import { useI18n } from "../i18n/index.jsx";
import { getMe, saveName } from "../lib/api.js";
import { useStore } from "../lib/store.jsx";
import { Icon } from "../components/Icon.jsx";

const ERRORS = {
  bad_code: "access.codeError",
  too_many_tries: "access.tooMany",
  no_name: "access.nameError",
  offline: "access.offline",
  setup: "access.setup",
  origin_not_allowed: "access.setup",
  server: "access.server",
};

export function Access() {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const [step, setStep] = useState("code");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // `busy` alone updates too late to stop a double submit
  const isCode = step === "code";

  const signIn = (saved) => dispatch({ type: "signIn", session: { name: saved, code: code.trim() } });

  async function submit(event) {
    event.preventDefault();
    if (sending.current) return;
    setError(null);
    if (isCode && !code.trim()) return setError("access.codeEmpty");
    sending.current = true;
    setBusy(true);
    try {
      if (isCode) {
        const me = await getMe(code);
        if (me.name) signIn(me.name);
        else setStep("name");
      } else {
        signIn((await saveName(code, name)).name);
      }
    } catch (e) {
      if (e.code === "bad_code") setStep("code");
      setError(ERRORS[e.code] || ERRORS.server);
    }
    sending.current = false;
    setBusy(false);
  }

  return (
    <main className="screen access">
      <div className="access-top">
        {isCode ? (
          <span />
        ) : (
          <button type="button" className="round-btn" disabled={busy} onClick={() => { setStep("code"); setError(null); }} aria-label={t("common.back")}>
            <Icon name="back" />
          </button>
        )}
        <LangSwitch />
      </div>
      <div className="access-hero">
        <Logo size={52} />
        <span className="access-food" aria-hidden="true">
          🥕 🧀 🥚 🍅 🥦
        </span>
      </div>
      <form onSubmit={submit} noValidate className="access-form">
        {state.revoked && (
          <p className="warning" role="status">
            {t("access.revoked")}
          </p>
        )}
        <h1>{t(isCode ? "access.title" : "access.nameTitle")}</h1>
        <p className="muted">{t(isCode ? "access.subtitle" : "access.nameText")}</p>
        <label className="field" key={step}>
          <span className="field-label">{t(isCode ? "access.codeLabel" : "access.nameLabel")}</span>
          <input
            type="text"
            value={isCode ? code : name}
            onChange={(e) => (isCode ? setCode : setName)(e.target.value)}
            placeholder={t(isCode ? "access.codePlaceholder" : "access.namePlaceholder")}
            autoComplete={isCode ? "off" : "given-name"}
            autoCapitalize={isCode ? "none" : "words"}
            autoCorrect={isCode ? "off" : undefined}
            spellCheck="false"
            maxLength={isCode ? 64 : 30}
            autoFocus
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "access-error" : undefined}
          />
        </label>
        <p id="access-error" className="field-error" role="alert">
          {error && t(error)}
        </p>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? t("access.checking") : t("common.continue")}
        </button>
      </form>
    </main>
  );
}
