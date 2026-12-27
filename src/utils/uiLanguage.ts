// The interface languages offered. An account saved with anything else shows English.
export const UI_LANGUAGES = ["en", "zh", "zhTraditional", "ja", "ko", "es", "fr", "de"];

export const supportedUiLanguage = (lang: string) => (UI_LANGUAGES.includes(lang) ? lang : "en");

// The language someone chose on this device. It holds until they sign in, also when the page is opened again
// (Google and the confirmation email both do that), and a new account starts with it.
export const PICKED_LANGUAGE_KEY = "pickedUiLanguage";

export const pickUiLanguage = (language: string) => localStorage.setItem(PICKED_LANGUAGE_KEY, language);

export function pickedUiLanguage(): string | undefined {
  const picked = localStorage.getItem(PICKED_LANGUAGE_KEY);
  return picked && UI_LANGUAGES.includes(picked) ? picked : undefined;
}
