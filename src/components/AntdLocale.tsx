import { useEffect, useState } from "react";
import { ConfigProvider } from "antd";
import type { Locale } from "antd/es/locale";
import { useTranslation } from "react-i18next";

// antd's own words (OK, Cancel, page numbers, empty tables), in English until the language has loaded
const LOCALES: Record<string, () => Promise<{ default: Locale }>> = {
  zh: () => import("antd/es/locale/zh_CN"),
  zhTraditional: () => import("antd/es/locale/zh_TW"),
  ja: () => import("antd/es/locale/ja_JP"),
  ko: () => import("antd/es/locale/ko_KR"),
  es: () => import("antd/es/locale/es_ES"),
  fr: () => import("antd/es/locale/fr_FR"),
  de: () => import("antd/es/locale/de_DE"),
};

export default function AntdLocale({ children }: { children: React.ReactNode }) {
  const { i18n: { language } } = useTranslation();
  const [locale, setLocale] = useState<Locale>();
  useEffect(() => {
    let current = true;
    const load = LOCALES[language];
    if (!load) setLocale(undefined);
    else load().then((texts) => current && setLocale(texts.default)).catch(() => undefined);
    return () => { current = false; };
  }, [language]);
  return <ConfigProvider locale={locale}>{children}</ConfigProvider>;
}
