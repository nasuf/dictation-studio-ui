import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { RootState } from "@/redux/store";
import { setUser } from "@/redux/userSlice";

// The language a user reads AI explanations in. Chosen at sign-up and in the profile, it is stored
// on the account and does not follow the interface language, so switching the interface doesn't
// change (or regenerate) the explanations. The backend keeps the source of truth; this mirrors it
// for the UI and for re-fetching when it changes.
export const EXPLANATION_LANGUAGES = ["en", "zh", "zhTraditional", "ja", "ko", "es", "fr", "de"] as const;
export type ExplanationLanguage = (typeof EXPLANATION_LANGUAGES)[number];

const isExplanationLanguage = (value?: string): value is ExplanationLanguage =>
  !!value && (EXPLANATION_LANGUAGES as readonly string[]).includes(value);

// What a new account starts with, on the sign-up form and for a first sign-in with Google
export const DEFAULT_EXPLANATION_LANGUAGE: ExplanationLanguage = "en";

// For accounts from before the choice existed: Chinese interfaces read Chinese, the rest English.
// The backend does the same (users/explanation_language.py).
export const explanationFromInterface = (uiLanguage?: string): ExplanationLanguage =>
  uiLanguage === "zh" || uiLanguage === "zhTraditional" ? uiLanguage : "en";

export const useExplanationLanguage = (): ExplanationLanguage => {
  const { i18n } = useTranslation();
  const stored = useSelector((state: RootState) => state.user.userInfo?.explanation_language);
  return isExplanationLanguage(stored) ? stored : explanationFromInterface(i18n.language);
};

export const EXPLANATION_LANGUAGE_OPTIONS: { value: ExplanationLanguage; label: string }[] = [
  { value: "en", label: "English" },
  { value: "zh", label: "简体中文" },
  { value: "zhTraditional", label: "繁體中文" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
  { value: "es", label: "Español" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
];

// Saves a new explanation language on the account. The account is updated only once the server has
// it, so whatever reloads on the change (insights, glossary) asks for the new one.
export const useSaveExplanationLanguage = () => {
  const dispatch = useDispatch();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  return async (value: ExplanationLanguage) => {
    if (!userInfo) return;
    await api.saveUserConfig({ explanation_language: value });
    dispatch(setUser({ ...userInfo, explanation_language: value }));
  };
};
