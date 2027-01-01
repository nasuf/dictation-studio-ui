import { gradeAnswer, type Grade, type GradedToken } from "./grading.ts";
import { inGap, wordDifferences } from "./differenceCauses.ts";
import { measureAnswer, type DictationAnalysis, type SentenceAttempt, type WrongSentence } from "./weakPoints.ts";

export interface Clip extends SentenceAttempt {
  videoId: string;
  channelId: string;
  transcriptVersion: string;
  title: string;
  index: number;
  fresh?: boolean;
  skill?: string;
  mode?: "words" | "semantic";
  attemptsLeft?: number;
  previousScore?: number;
  reportId?: number;
}

function measurementId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // A local-network preview on an older browser can lack randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

// Keep only short, aligned contrasts, never a full typed sentence or an unmatched insertion.
function wordContrasts(grade: Grade, language?: string) {
  const whole = wordDifferences(grade, language);
  if (whole) {
    const seen = new Set<string>();
    return whole.filter(({ word, typed = "" }) => word && word.length <= 56 && typed.length <= 56 && !/[@:/]/.test(word + typed) &&
      !seen.has(word) && seen.add(word)).slice(0, 10).map(({ word, typed }) => typed ? { word, typed } : { word });
  }
  const phrase = (tokens: GradedToken[], indexes: number[]) => {
    if (!indexes.length || indexes.length > 4) return "";
    const parts = indexes.map(i => tokens[i].word.normalize("NFKC").replace(/[’‘]/g,"'")
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,"").toLowerCase()).filter(Boolean);
    const text = parts.join(parts.some(p => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(p)) ? "" : " ");
    return text.length <= 56 && !/[@:/]/.test(text) ? text : "";
  };
  const words = new Map<string, {word:string;typed?:string}>();
  const gaps = inGap(grade);
  for (const edit of grade.edits) {
    // Every small word of a stretch left out would otherwise become a "frequent mistake"
    if (edit.expected.length && edit.expected.every(i => gaps.has(i))) continue;
    const word = phrase(grade.transcriptResult, edit.expected);
    const typed = phrase(grade.originalInputResult, edit.actual);
    if (!word || words.has(word) || word === typed) continue;
    words.set(word, typed ? { word, typed } : { word });
    if (words.size === 10) break;
  }
  return [...words.values()];
}

// How the answer was reached. `second` is another try before the subtitle was shown: not a first
// attempt, and not a review of a known sentence either.
export interface Listening {
  plays?: number;
  rate?: number;
  second?: boolean;
}

export const coachEvent = (index: number, sentence: SentenceAttempt, review: boolean, listening: Listening = {}) => {
  const grade = gradeAnswer(sentence.userInput ?? "", sentence.transcript, sentence.language);
  const { details, ...skills } = measureAnswer(sentence, grade);
  return {
    id: measurementId(),
    index,
    score: Math.min(grade.edits.length ? 99 : 100, Math.round(grade.completionPercentage)),
    units: Math.max(1, grade.units),
    review: review || !!listening.second,
    wrongWords: wordContrasts(grade, sentence.language),
    ...skills,
    details: { ...details, ...listening },
  };
};

export type Measurement = ReturnType<typeof coachEvent>;
export type JointInput = { index: number; retelling: string; measurement: Measurement };

// Compare rates with a small sample discount. A frequent, mostly correct category should not
// displace an error changing the claim, even in a sentence with a high word-match score.
export function priorities(analysis: DictationAnalysis) {
  const important = new Set(analysis.wrong.filter(row => row.impact).flatMap(row => row.keys));
  const weight = ([key, s]: [string, {total: number; errors: number}]) =>
    (important.has(key as WrongSentence["keys"][number]) ? 1 : 0) + s.errors / (s.total + 2);
  return Object.entries(analysis.skills).filter(([, s]) => s.errors > 0)
    .sort((a, b) => weight(b) - weight(a) || b[1].errors - a[1].errors);
}

export function focusRows(analysis: DictationAnalysis): WrongSentence[] {
  const chosen = new Set<WrongSentence>();
  const rows = [...analysis.wrong].sort((a, b) => Number(b.impact) - Number(a.impact) || a.score - b.score);
  // Cover more than one skill, then fill remaining slots by meaning change and score.
  for (const [key] of priorities(analysis)) {
    const example = rows.find(row => row.keys.some(k => k === key));
    if (example) chosen.add(example);
  }
  rows.forEach(row => chosen.add(row));
  return [...chosen].sort((a,b) => Number(b.impact) - Number(a.impact));
}

export function reportData(analysis: DictationAnalysis, rows: SentenceAttempt[], transcriptVersion?: string) {
  const wrong = focusRows(analysis);
  const wrongIds = new Set(wrong.map(w => w.index));
  const correctIndexes = rows.flatMap((s, i) => s.userInput?.trim() && !wrongIds.has(i) ? [i] : []);
  return {
    transcriptVersion, answered: analysis.answered, accuracy: analysis.accuracy, skills: analysis.skills,
    correctIndexes: correctIndexes.length > 2 ? [correctIndexes[0], correctIndexes[correctIndexes.length - 1]] : correctIndexes,
    wrong: wrong.slice(0, 12).map(({ index, typed, correct, impact }) => ({ index, typed, correct, impact })),
    weakPoints: Object.fromEntries(analysis.weakPoints.map(w => [w.key, w.count])),
    weakPointsLeftOut: Object.fromEntries(analysis.weakPoints.map(w => [w.key, w.missed])),
    leftOut: analysis.leftOut, writtenWrong: analysis.writtenWrong, unfinished: analysis.unfinished,
    causes: Object.fromEntries(analysis.causes.map(({ key, indexes }) => [key, indexes.length])),
  };
}

export async function answerId(answers: SentenceAttempt[]): Promise<string> {
  if (!crypto.subtle) return ""; // The server also fingerprints the bounded evidence.
  const payload = JSON.stringify(answers.map(s => s.userInput?.trim() || ""));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
