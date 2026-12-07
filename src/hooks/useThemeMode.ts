import { useSyncExternalStore } from "react";

// Light, dark, or auto: follow the system's appearance, and change with it. Auto is the default.
export type ThemeMode = "auto" | "light" | "dark";
export const THEME_MODES: ThemeMode[] = ["auto", "light", "dark"];

const STORAGE_KEY = "themeMode";
// The old on/off setting: "false" was written on every load, so only "true" was a real choice
const legacy = localStorage.getItem("darkMode");
if (legacy !== null) {
  if (legacy === "true" && !localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, "dark");
  localStorage.removeItem("darkMode");
}

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

const read = (): ThemeMode => {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "light" || saved === "dark" ? saved : "auto";
};
let mode = read();

systemDark.addEventListener("change", emit);
// Another tab changed it
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  mode = read();
  emit();
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setThemeMode = (next: ThemeMode) => {
  mode = next;
  localStorage.setItem(STORAGE_KEY, next);
  emit();
};

export const useThemeMode = () => {
  const snapshot = useSyncExternalStore(subscribe, () => `${mode}:${systemDark.matches ? 1 : 0}`);
  const [current, dark] = snapshot.split(":");
  return {
    mode: current as ThemeMode,
    isDark: current === "dark" || (current === "auto" && dark === "1"),
    setMode: setThemeMode,
  };
};
