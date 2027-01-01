// Sorts the differences of one answer by how they look, so practice can fit them. The type describes the
// text. It is a likely reason, not a proven one: only a second listen shows whether a word can be heard.
import type { Grade, GradedToken } from "./grading.ts";
import { eastAsianDifferences, type WordDifference } from "./eastAsian.ts";
import {
  EUROPEAN, europeanSound, fold, isElided, isEuropean, sameEuropeanStem, type EuropeanLanguage,
} from "./europeanLanguages.ts";
import { CONTRACTION, FUNCTION_WORDS, cleanWord as clean, sameStem } from "./wordForms.ts";

export const DIFFERENCE_CAUSES = ["gap", "boundary", "weak", "ending", "sound", "word", "spelling"] as const;
export type DifferenceCause = typeof DIFFERENCE_CAUSES[number];

// Japanese and Korean have particles instead of small words, and endings of their own. The names and advice say so.
const OWN_TEXTS: Partial<Record<DifferenceCause, [string, string[]]>> = {
  weak: ["particles", ["ja", "ko"]], ending: ["verbs", ["ja", "ko"]], spelling: ["kana", ["ja"]],
};
const ownText = (cause: DifferenceCause, language?: string) => {
  const [name, languages] = OWN_TEXTS[cause] ?? [];
  return name && language && languages?.includes(language) ? `${cause}_${name}` : cause;
};
export const causeKey = (cause: DifferenceCause, language?: string) => "reportCause_" + ownText(cause, language);
export const causeTipKey = (cause: DifferenceCause, language?: string) => "reportCauseTip_" + ownText(cause, language);

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// Consecutive words with nothing written for them. Chinese and Japanese are counted in characters.
const GAP_WORDS = 4;
const GAP_CHARACTERS = 6;

// The words inside stretches the learner left out
export function inGap(grade: Grade): Set<number> {
  const missing = new Set(grade.edits.filter((edit) => edit.kind === "missing").flatMap((edit) => edit.expected));
  const gaps = new Set<number>();
  let run: number[] = [];
  const close = () => {
    const limit = run.some((i) => CJK.test(grade.transcriptResult[i].word)) ? GAP_CHARACTERS : GAP_WORDS;
    if (run.length >= limit) run.forEach((i) => gaps.add(i));
    run = [];
  };
  // Nothing written at all is an unanswered sentence, not a gap in an answer
  if (!grade.originalInputResult.some(({ word }) => clean(word))) return gaps;
  grade.transcriptResult.forEach(({ word }, i) => {
    // Punctuation on its own neither fills nor ends a gap
    if (!clean(word)) return;
    if (missing.has(i)) run.push(i);
    else close();
  });
  close();
  return gaps;
}

// Written differently, said the same
const SAME_SOUND = [
  "its it's", "your you're ur", "you u", "are r", "there their they're", "to too two", "whose who's", "hear here",
  "by buy bye", "for four", "no know", "new knew", "right write", "week weak", "our hour", "one won", "see sea",
  "be bee", "i eye", "so sew", "some sum", "son sun", "wear where", "whether weather", "which witch", "wait weight",
  "way weigh", "piece peace", "break brake", "meet meat", "read red", "through threw", "ok okay", "than then",
].map((group) => new Set(group.split(" ")));
const sameSound = (a: string, b: string) => SAME_SOUND.some((group) => group.has(a) && group.has(b));

const letters = (words: string[]) => fold(words.join("")).replace(/[^\p{L}\p{N}]/gu, "");

// Consonants as they are usually said: a word with the same frame is most often a misspelling
const frame = (word: string) => letters([word])
  .replace(/^kn/, "n").replace(/^wr/, "r").replace(/ph/g, "f").replace(/gh/g, "").replace(/ck/g, "k")
  .replace(/c(?=[eiy])/g, "s").replace(/[cq]/g, "k").replace(/x/g, "ks").replace(/z/g, "s")
  .replace(/^[aeiouy]+/, "A").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");

function similarity(a: string, b: string) {
  const longest = Math.max(a.length, b.length);
  if (!longest) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return 1 - previous[b.length] / longest;
}

const isSmall = (word: string, european?: EuropeanLanguage) => european
  ? isElided(word, european) || EUROPEAN[european].functionWords.has(fold(word))
  : FUNCTION_WORDS.has(word) || CONTRACTION.test(word);

function wordCause(expected: string[], typed: string[], european?: EuropeanLanguage): DifferenceCause {
  const word = expected.join(" ");
  const answer = typed.join(" ");
  if (answer) {
    if (sameSound(word, answer)) return "spelling";
    if (european ? sameEuropeanStem(fold(word), fold(answer), european) : sameStem(word, answer)) return "ending";
    if (!isSmall(word, european) && (european
      ? typed.length === 1 && europeanSound(word, european).length >= 2 && europeanSound(word, european) === europeanSound(answer, european)
      : frame(word).length >= 3 && frame(word) === frame(answer))) return "spelling";
  }
  if (expected.every((item) => isSmall(item, european))) return "weak";
  return answer && similarity(letters(expected), letters(typed)) >= 0.5 ? "sound" : "word";
}

// Japanese and Korean: each word that differs, with its type. Null for the other languages.
export const wordDifferences = (grade: Grade, language?: string): WordDifference[] | null =>
  eastAsianDifferences(grade, language, inGap(grade), (word, typed) => wordCause([clean(word)], typed ? [clean(typed)] : []));

export function diagnoseDifferences(grade: Grade, language?: string): DifferenceCause[] {
  const european = isEuropean(language) ? language : undefined;
  const gaps = inGap(grade);
  const found = new Set<DifferenceCause>(gaps.size ? ["gap"] : []);
  const words = wordDifferences(grade, language);
  if (words) {
    words.forEach(({ cause }) => found.add(cause));
    return DIFFERENCE_CAUSES.filter((cause) => found.has(cause));
  }
  const text = (tokens: GradedToken[], indexes: number[]) => indexes.map((i) => clean(tokens[i].word)).filter(Boolean);
  const differences = grade.edits
    .filter((edit) => !edit.expected.length || !edit.expected.every((i) => gaps.has(i)))
    .map((edit) => ({
      edit, expected: text(grade.transcriptResult, edit.expected), typed: text(grade.originalInputResult, edit.actual),
    }));
  const latin = !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
    .test(grade.transcriptResult.map(({ word }) => word).join(""));

  // Neighbouring differences whose letters nearly agree as a whole: the sounds were caught and cut elsewhere
  const follows = (a: number[], b: number[]) => !a.length || !b.length || b[0] - a[a.length - 1] === 1;
  const groups: (typeof differences)[] = [];
  differences.forEach((item) => {
    const last = groups.at(-1)?.at(-1);
    if (last && follows(last.edit.expected, item.edit.expected) && follows(last.edit.actual, item.edit.actual)) groups.at(-1)!.push(item);
    else groups.push([item]);
  });
  for (const group of groups) {
    const expected = group.flatMap((item) => item.expected);
    const typed = group.flatMap((item) => item.typed);
    const causes = group.filter((item) => item.expected.length)
      .map((item) => latin ? wordCause(item.expected, item.typed, european) : "word");
    const recut = latin && expected.length && typed.length && expected.length + typed.length >= 3 &&
      !causes.includes("ending") && !causes.includes("spelling") && similarity(letters(expected), letters(typed)) >= 0.7;
    if (recut) found.add("boundary");
    else causes.forEach((cause) => found.add(cause));
  }
  return DIFFERENCE_CAUSES.filter((cause) => found.has(cause));
}
