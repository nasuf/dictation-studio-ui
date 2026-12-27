// The language a learner practises: picked once, then kept on this device and with the account.
import { LANGUAGES } from "./const.ts";

const KEY = "learningLanguage";
const VALUES: string[] = Object.values(LANGUAGES);

// The order languages are offered and listed in
export const LANGUAGE_ORDER = ["en", "ja", "ko", "es", "fr", "de", "zh"];
export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", ja: "日本語", ko: "한국어", es: "Español", fr: "Français", de: "Deutsch", zh: "中文",
};

export const isLearningLanguage = (value: unknown): value is string => typeof value === "string" && VALUES.includes(value);

// Null until the learner has chosen. "all" is a choice too.
export function savedLearningLanguage(): string | null {
  try {
    const value = localStorage.getItem(KEY);
    return isLearningLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberLearningLanguage(value: string) {
  try {
    localStorage.setItem(KEY, value);
  } catch { /* Private mode: the choice lasts for this visit */ }
}

// Ask again, as on a new device
export function forgetLearningLanguage() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* Nothing was kept */ }
}

const rank = (language: string) => {
  const at = LANGUAGE_ORDER.indexOf(language);
  return at < 0 ? LANGUAGE_ORDER.length : at;
};
export const byLanguage = (a: { language: string }, b: { language: string }) =>
  rank(a.language) - rank(b.language) || a.language.localeCompare(b.language);

// Every language with channels, and how many it has
export function languagesOnOffer(channels: { language: string }[]) {
  const counts = new Map<string, number>();
  channels.forEach(({ language }) => counts.set(language, (counts.get(language) ?? 0) + 1));
  return [...counts].filter(([language]) => language in LANGUAGE_NAMES)
    .map(([language, count]) => ({ language, count })).sort(byLanguage);
}
