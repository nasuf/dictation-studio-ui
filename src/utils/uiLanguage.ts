// The interface languages offered. An account saved with anything else shows English.
export const UI_LANGUAGES = ["en", "zh", "zhTraditional", "ja", "ko", "es", "fr", "de"];

export const UI_LANGUAGE_NAMES: Record<string, string> = {
  en: "English", zh: "简体中文", zhTraditional: "繁體中文", ja: "日本語", ko: "한국어", es: "Español", fr: "Français", de: "Deutsch",
};

export const supportedUiLanguage = (lang: string) => (UI_LANGUAGES.includes(lang) ? lang : "en");

// The language someone chose on this device. It holds until they sign in, also when the page is opened again
// (Google and the confirmation email both do that), and a new account starts with it.
export const PICKED_LANGUAGE_KEY = "pickedUiLanguage";

export const pickUiLanguage = (language: string) => localStorage.setItem(PICKED_LANGUAGE_KEY, language);

export function pickedUiLanguage(): string | undefined {
  const picked = localStorage.getItem(PICKED_LANGUAGE_KEY);
  return picked && UI_LANGUAGES.includes(picked) ? picked : undefined;
}

// The first language of the browser the interface comes in. Chinese in Taiwan, Hong Kong and Macau is traditional.
export function browserUiLanguage(tags: readonly string[]): string {
  for (const tag of tags) {
    const [language, ...rest] = tag.toLowerCase().split("-");
    if (language === "zh") return rest.some((part) => ["hant", "tw", "hk", "mo"].includes(part)) && !rest.includes("hans") ? "zhTraditional" : "zh";
    if (UI_LANGUAGES.includes(language)) return language;
  }
  return "en";
}

// For someone not signed in, and for the account they create: their choice, else what the browser says
export const visitorUiLanguage = () =>
  pickedUiLanguage() ?? browserUiLanguage(navigator.languages ?? [navigator.language]);
