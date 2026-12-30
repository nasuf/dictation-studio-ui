// Word by word (graded against the subtitles), the meaning retold in the learner's words (scored by the AI), or
// both on the same sentence before its original is shown
export const DICTATION_MODES = ["words", "semantic", "combined"] as const;
export type DictationMode = typeof DICTATION_MODES[number];

const KEY = "dictationMode";
export const savedMode = (): DictationMode =>
  DICTATION_MODES.find((mode) => mode === localStorage.getItem(KEY)) ?? "words";
export const rememberMode = (mode: DictationMode) => localStorage.setItem(KEY, mode);
