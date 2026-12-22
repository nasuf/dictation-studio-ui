import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { RootState } from "@/redux/store";
import { setUser } from "@/redux/userSlice";

// The language a user reads AI explanations in. Chosen at sign-up and in the profile, it is stored
// on the account and does not follow the interface language, so switching the interface doesn't
// change (or regenerate) the explanations. The backend keeps the source of truth; this mirrors it
// for the UI and for re-fetching when it changes.
export const EXPLANATION_LANGUAGES = ["zh", "zhTraditional", "en", "ja", "ko"] as const;
export type ExplanationLanguage = (typeof EXPLANATION_LANGUAGES)[number];

const isExplanationLanguage = (value?: string): value is ExplanationLanguage =>
  !!value && (EXPLANATION_LANGUAGES as readonly string[]).includes(value);

// The explanation language to offer someone who hasn't picked one: Chinese interfaces read Chinese,
// the rest English.
export const explanationFromInterface = (uiLanguage?: string): ExplanationLanguage =>
  uiLanguage === "zh" || uiLanguage === "zhTraditional" ? uiLanguage : "en";

// For a new account: the browser's Chinese if it has one, else what the interface suggests
export const guessExplanationLanguage = (uiLanguage?: string): ExplanationLanguage => {
  const browser = (typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : []).map((l) =>
    l.toLowerCase()
  );
  const chinese = browser.find((l) => l.startsWith("zh"));
  if (chinese) return /hant|tw|hk|mo/.test(chinese) ? "zhTraditional" : "zh";
  return explanationFromInterface(uiLanguage);
};

export const useExplanationLanguage = (): ExplanationLanguage => {
  const { i18n } = useTranslation();
  const stored = useSelector((state: RootState) => state.user.userInfo?.explanation_language);
  return isExplanationLanguage(stored) ? stored : explanationFromInterface(i18n.language);
};

export const EXPLANATION_LANGUAGE_OPTIONS: { value: ExplanationLanguage; label: string }[] = [
  { value: "zh", label: "简体中文" },
  { value: "zhTraditional", label: "繁體中文" },
  { value: "en", label: "English" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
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
