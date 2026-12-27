import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";
import { rememberLanguage } from "@/utils/i18n";
import { supportedUiLanguage } from "@/utils/uiLanguage";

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
