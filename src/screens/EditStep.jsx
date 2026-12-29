// Editing one onboarding answer from Profile. Changes apply as they are made;
// on leaving, the week is planned again if something that shapes it changed.
import { useEffect, useRef } from "react";
import { useToast } from "../components/Toast.jsx";
import { useI18n } from "../i18n/index.jsx";
import { buildPlan } from "../lib/plan.js";
import { back } from "../lib/router.js";
import { useCatalog, useStore } from "../lib/store.jsx";
import { Onboarding } from "./onboarding/Onboarding.jsx";
import { STEPS } from "./onboarding/steps.jsx";

const PLAN_KEYS = ["meals", "days", "moods", "diets", "dislikes", "allergies", "appliances"];
const snapshot = (profile) => JSON.stringify(PLAN_KEYS.map((key) => profile[key]));

export function EditStep({ stepId }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const { recipes, byId } = useCatalog();
  const toast = useToast();
  const latest = useRef(state);
  latest.current = state;
  const start = useRef(state.profile);

  useEffect(
    () => () => {
      const { profile, fridge, plan } = latest.current;
      const { valid } = STEPS.find((s) => s.id === stepId) || {};
      if (valid && !valid(profile)) {
        // Left with nothing chosen (no days, no meals): keep the earlier answer.
        dispatch({ type: "profile", patch: start.current });
      } else if (snapshot(profile) !== snapshot(start.current) && plan.length) {
        dispatch({ type: "plan", plan: buildPlan({ recipes, byId, profile, fridge, today: new Date() }) });
      }
    },
    [dispatch, recipes, byId, stepId]
  );

  return (
    <Onboarding
      stepId={stepId}
      edit
      onSave={() => {
        toast(t("profile.saved"));
        back("/profile");
      }}
    />
  );
}
