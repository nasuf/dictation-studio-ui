import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { api } from "@/api/api";
import { RootState } from "@/redux/store";
import { setLanguage } from "@/redux/userSlice";
import { rememberLanguage } from "@/utils/i18n";
import { pickUiLanguage, supportedUiLanguage } from "@/utils/uiLanguage";

export const useLanguageToggle = () => {
  const { i18n } = useTranslation();
  const dispatch = useDispatch();
  const signedIn = useSelector((state: RootState) => !!state.user.userInfo);
  // Changes once the texts are there: some languages load on demand
  const currentLanguage = supportedUiLanguage(i18n.language);

  const toggleLanguage = useCallback(
    (lang: string) => {
      const supported = supportedUiLanguage(lang);
      i18n.changeLanguage(supported);
      rememberLanguage(supported);
    },
    [i18n]
  );

  // Someone picks a language: kept on this device, and with the account when signed in
  const chooseLanguage = useCallback(
    (lang: string) => {
      pickUiLanguage(lang);
      toggleLanguage(lang);
      if (!signedIn) return;
      dispatch(setLanguage(lang));
      void api.saveUserConfig({ language: lang });
    },
    [toggleLanguage, signedIn, dispatch]
  );

  return { toggleLanguage, chooseLanguage, currentLanguage };
};
