// What a finished (or stopped) dictation says about the listener: each answered sentence is graded
// (grading.ts) and its wrong words sorted into weak points. No AI involved; the AI summary is
// written from this.

import { gradeAnswer, type Grade, type GradedToken } from "./grading.ts";

export type WeakPointKey =
  | "functionWords"
  | "wordEndings"
  | "contractions"
  | "numbers"
  | "nearMisses"
  | "longWords"
  | "fastSentences";

export interface SentenceAttempt {
  transcript: string;
  userInput?: string;
  start: number;
  end: number;
}

export interface WrongSentence {
  index: number;
  correct: string;
  typed: string;
  // 0–100
  score: number;
}

export interface DictationAnalysis {
  answered: number;
  // 0–100, over the answered sentences' units (words; CJK characters)
  accuracy: number;
  // Only the weak points that came up, most frequent first
  weakPoints: { key: WeakPointKey; count: number; examples: string[] }[];
  // Lowest score first
  wrong: WrongSentence[];
}

// Small English words that carry grammar rather than meaning: the ones listeners drop
const FUNCTION_WORDS = new Set(
  (
    "a an the to of in on at for from with by as into onto about than and or but so if " +
    "is am are was were be been being do does did have has had will would can could shall should may might must " +
    "it its he him his she her they them their we us our you your i me my this that these those there"
  ).split(" ")
);
const NUMBER_WORDS = new Set(
  (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen " +
    "seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million " +
    "billion first second third fourth fifth sixth seventh eighth ninth tenth half"
  ).split(" ")
);
const ENDING = /(?:ies|es|s|ed|d|ing|'s)$/;
// Faster than this (words per minute) a sentence counts as fast speech
const FAST_WPM = 180;
// Below this score (0–100) an answered sentence counts as wrong
const WRONG_BELOW = 100;
const MAX_EXAMPLES = 3;

const clean = (word: string) =>
  word
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`´ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}\p{M}'-]/gu, "")
    .replace(/^['-]+|['-]+$/g, "");

const stem = (word: string) => word.replace(ENDING, "");

const isLatin = (word: string) => /^[a-z][a-z'-]*$/.test(word);

// The category of one wrong transcript word; typed is the near word the user wrote for it, if any
const categorize = (word: string, status: GradedToken["status"], typed?: string): WeakPointKey | null => {
  if (/\d/.test(word) || NUMBER_WORDS.has(word)) return "numbers";
  if (!isLatin(word)) return status === "near" ? "nearMisses" : null;
  if (word.includes("'")) return "contractions";
  if (FUNCTION_WORDS.has(word)) return "functionWords";
  if (status === "near" && typed && typed !== word && stem(typed) === stem(word)) return "wordEndings";
  if (status === "near") return "nearMisses";
  if (word.replace(/['-]/g, "").length >= 8) return "longWords";
  return null;
};

// One answered sentence's wrong words, each with its weak point (null when it fits none), and
// whether the sentence was fast speech the user mostly missed
const wrongWords = (grade: Grade, sentence: SentenceAttempt) => {
  const words: { key: WeakPointKey | null; word: string }[] = [];
  // Near words pair up in order between the transcript and the answer
  const nearTyped = grade.originalInputResult.filter((t) => t.status === "near").map((t) => clean(t.word));
  let nearIndex = 0;
  for (const token of grade.transcriptResult) {
    if (token.isCorrect) continue;
    const word = clean(token.word);
    if (!word) continue;
    const typedWord = token.status === "near" ? nearTyped[nearIndex++] : undefined;
    words.push({ key: categorize(word, token.status, typedWord), word });
  }
  const size = sentence.transcript.split(/\s+/).filter(Boolean).length;
  const seconds = sentence.end - sentence.start;
  const fast = seconds > 0 && (size / seconds) * 60 >= FAST_WPM && grade.completionPercentage < 80;
  return { words, fast };
};

export interface SentenceDiagnosis {
  // 0–100
  score: number;
  // The weak points in this sentence, with its words, most words first
  weakPoints: { key: WeakPointKey; words: string[] }[];
  // Wrong words that fit no weak point
  other: string[];
}

// What one answered sentence says about the listener, sorted like the whole-video summary; null
// when nothing was typed
export const diagnoseSentence = (sentence: SentenceAttempt): SentenceDiagnosis | null => {
  const typed = sentence.userInput?.trim();
  if (!typed) return null;
  const grade = gradeAnswer(typed, sentence.transcript);
  const score = Math.round(grade.completionPercentage);
  if (grade.completionPercentage >= WRONG_BELOW) return { score, weakPoints: [], other: [] };
  const { words, fast } = wrongWords(grade, sentence);
  const byKey = new Map<WeakPointKey, string[]>();
  const other: string[] = [];
  for (const { key, word } of words) {
    if (!key) {
      if (!other.includes(word)) other.push(word);
      continue;
    }
    const list = byKey.get(key) ?? [];
    if (!list.includes(word)) list.push(word);
    byKey.set(key, list);
  }
  if (fast) byKey.set("fastSentences", []);
  return {
    score,
    weakPoints: [...byKey.entries()].map(([key, list]) => ({ key, words: list })).sort((a, b) => b.words.length - a.words.length),
    other,
  };
};

export const analyzeDictation = (sentences: SentenceAttempt[]): DictationAnalysis => {
  const tally = new Map<WeakPointKey, { count: number; examples: string[] }>();
  const add = (key: WeakPointKey, example: string) => {
    const entry = tally.get(key) ?? { count: 0, examples: [] };
    entry.count++;
    if (example && entry.examples.length < MAX_EXAMPLES && !entry.examples.includes(example)) entry.examples.push(example);
    tally.set(key, entry);
  };

  let answered = 0;
  let words = 0;
  let credit = 0;
  const wrong: WrongSentence[] = [];

  sentences.forEach((sentence, index) => {
    const typed = sentence.userInput?.trim();
    if (!typed) return;
    answered++;
    const grade = gradeAnswer(typed, sentence.transcript);
    // Weighted as in dictationProgress, so the summary shows the accuracy of the progress bar
    const weight = Math.max(grade.units, 1);
    words += weight;
    credit += (weight * grade.completionPercentage) / 100;
    if (grade.completionPercentage >= WRONG_BELOW) return;

    wrong.push({ index, correct: sentence.transcript, typed, score: Math.round(grade.completionPercentage) });
    const { words: wrongOnes, fast } = wrongWords(grade, sentence);
    wrongOnes.forEach(({ key, word }) => key && add(key, word));
    if (fast) add("fastSentences", "");
  });

  return {
    answered,
    accuracy: words ? Math.round((credit / words) * 100) : 0,
    weakPoints: [...tally.entries()]
      .map(([key, { count, examples }]) => ({ key, count, examples }))
      .sort((a, b) => b.count - a.count),
    wrong: wrong.sort((a, b) => a.score - b.score),
  };
};
