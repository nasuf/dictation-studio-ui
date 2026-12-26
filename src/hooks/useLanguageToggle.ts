import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";
import { rememberLanguage } from "@/utils/i18n";

// The interface languages offered. An account saved with anything else shows English.
export const UI_LANGUAGES = ["en", "zh", "zhTraditional", "ja", "ko", "es", "fr", "de"];

export const supportedUiLanguage = (lang: string) => (UI_LANGUAGES.includes(lang) ? lang : "en");

export const useLanguageToggle = () => {
  const { i18n } = useTranslation();
  const [currentLanguage, setCurrentLanguage] = useState(supportedUiLanguage(i18n.language));

  const toggleLanguage = useCallback(
    (lang: string) => {
      const supported = supportedUiLanguage(lang);
      i18n.changeLanguage(supported);
      setCurrentLanguage(supported);
      rememberLanguage(supported);
    },
    [i18n]
  );

  return { toggleLanguage, currentLanguage };
};
