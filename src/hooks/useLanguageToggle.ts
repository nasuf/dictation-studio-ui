import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";

// The interface languages offered for now. Japanese and Korean are hidden until the AI analysis
// speaks them too; an account saved with one of them shows English.
export const UI_LANGUAGES = ["en", "zh", "zhTraditional"];

export const supportedUiLanguage = (lang: string) => (UI_LANGUAGES.includes(lang) ? lang : "en");

export const useLanguageToggle = () => {
  const { i18n } = useTranslation();
  const [currentLanguage, setCurrentLanguage] = useState(supportedUiLanguage(i18n.language));

  const toggleLanguage = useCallback(
    (lang: string) => {
      const supported = supportedUiLanguage(lang);
      i18n.changeLanguage(supported);
      setCurrentLanguage(supported);
    },
    [i18n]
  );

  return { toggleLanguage, currentLanguage };
};
