// Keys the dictation shortcuts can use, and how to name them on the user's platform.

export const IS_MAC =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      // Deprecated, but the only source in Safari and Firefox
      navigator.platform ||
      navigator.userAgent
  );

// The shortcuts fire while the answer box has focus, so only keys that type nothing can be
// chosen. Shift (capitals), Space, letters, digits and Escape (stops voice input) are left
// out; so is the Windows key, which opens the Start menu.
export const SHORTCUT_OPTIONS: string[] = IS_MAC
  ? ["Tab", "Enter", "ControlLeft", "AltLeft", "MetaLeft", "ArrowUp", "ArrowDown"]
  : ["Tab", "Enter", "ControlLeft", "AltLeft", "ArrowUp", "ArrowDown"];

// Either Ctrl, either Alt and so on count as the same key
export const baseKey = (code?: string) => (code ?? "").replace(/(Left|Right)$/, "");

export const sameKey = (a?: string, b?: string) => Boolean(a) && baseKey(a) === baseKey(b);

const MAC_NAMES: Record<string, string> = {
  Control: "⌃ Control",
  Alt: "⌥ Option",
  Meta: "⌘ Command",
  // U+FE0E asks for the text glyph; without it macOS draws ↩ as a colour emoji
  Enter: "↩\uFE0E Return",
  Tab: "⇥ Tab",
  Shift: "⇧ Shift",
};

const PC_NAMES: Record<string, string> = {
  Control: "Ctrl",
  Alt: "Alt",
  Meta: "Win",
  Enter: "Enter",
  Tab: "Tab",
  Shift: "Shift",
};

const COMMON_NAMES: Record<string, string> = {
  Space: "Space",
  ArrowUp: "↑ Up",
  ArrowDown: "↓ Down",
  ArrowLeft: "← Left",
  ArrowRight: "→ Right",
  Escape: "Esc",
  Backspace: "Backspace",
  Delete: "Delete",
  Home: "Home",
  End: "End",
  PageUp: "Page Up",
  PageDown: "Page Down",
};

// A key code (KeyboardEvent.code) as the user's keyboard labels it
export const keyCodeToDisplayName = (keyCode: string): string => {
  const key = baseKey(keyCode);
  const platformName = (IS_MAC ? MAC_NAMES : PC_NAMES)[key];
  if (platformName) return platformName;
  if (COMMON_NAMES[key]) return COMMON_NAMES[key];
  if (keyCode.startsWith("Key")) return keyCode.slice(3);
  if (keyCode.startsWith("Digit")) return keyCode.slice(5);
  return keyCode;
};
