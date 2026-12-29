import { Icon } from "../../components/Icon.jsx";
import { LangSwitch } from "../../components/LangSwitch.jsx";
import { PrefsFile } from "../../components/PrefsFile.jsx";
import { useI18n } from "../../i18n/index.jsx";
import { back, navigate } from "../../lib/router.js";
import { useStore } from "../../lib/store.jsx";
import { STEPS } from "./steps.jsx";

function Header({ index, onBack }) {
  const { t } = useI18n();
  return (
    <header className="step-head">
      <button type="button" className="round-btn" onClick={onBack} aria-label={t("common.back")}>
        <Icon name="back" />
      </button>
      {index === null ? (
        <span className="step-space" />
      ) : (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={index + 1} aria-label={t("onb.progress", { n: index + 1, total: STEPS.length })}>
          <span style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>
      )}
      {index === 0 && <LangSwitch />}
    </header>
  );
}

/** One question per screen. `edit` is the Profile variant with a Done button: changes apply at once. */
export function Onboarding({ stepId, edit = false, onSave }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const index = Math.max(0, STEPS.findIndex((s) => s.id === stepId));
  const { id, Body, valid } = STEPS[index];
  const profile = state.profile;
  const ok = valid ? valid(profile) : true;
  const last = index === STEPS.length - 1;

  const update = (patch) => dispatch({ type: "profile", patch });

  function next() {
    if (edit) return onSave();
    navigate(last ? "/building" : `/onboarding/${STEPS[index + 1].id}`);
  }

  function goBack() {
    if (edit) return back("/profile");
    if (index === 0) return dispatch({ type: "signOut" });
    back(`/onboarding/${STEPS[index - 1].id}`);
  }

  let label = t("common.continue");
  if (edit) label = t("common.done");
  else if (id === "dislikes" && !profile.dislikes.length) label = t("onb.dislikes.everything");
  else if (id === "have") {
    const count = Object.keys(state.fridge).length;
    label = count ? t("onb.have.selected", { count }) : t("onb.have.skip");
  } else if (last) label = t("onb.kitchen.build");

  return (
    <main className="screen onboarding">
      <Header index={edit ? null : index} onBack={goBack} />
      <div className="step-body" key={id}>
        <h1>{t(`onb.${id}.title`)}</h1>
        <Body profile={profile} update={update} />
        {/* A setting the file got wrong has to be looked at: then the questions go on, already filled in. */}
        {index === 0 && !edit && <PrefsFile onLoaded={(problems) => !problems.length && navigate("/building")} />}
      </div>
      <footer className="step-foot">
        {!ok && (
          <p className="field-error center" role="alert">
            {t(`onb.${id}.need`)}
          </p>
        )}
        <button type="button" className="btn primary" disabled={!ok} onClick={next}>
          {label}
        </button>
      </footer>
    </main>
  );
}
