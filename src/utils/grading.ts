// Grades a dictation answer against the original sentence, the way speech recognition is scored
// (WER): both texts are normalized into comparable units, aligned in order by edit distance, and
// each unit is marked correct, near (a close misspelling, half credit), missing or extra.
// Chinese and Japanese are compared character by character, Korean by syllable.

import { changesMeaning, normalizeSpokenNumbers, numericKeys, numericWord, smallNumberKeys } from "./englishNumbers.ts";

export type GradeStatus = "correct" | "near" | "missing" | "extra";

export interface GradedToken {
  // As written in the original text (punctuation included)
  word: string;
  // Transcript tokens: correct, near or missing. Input tokens: correct, near or extra.
  // Tokens with nothing to compare (pure punctuation) count as correct.
  status: GradeStatus;
  isCorrect: boolean;
}

export interface Grade {
  transcriptResult: GradedToken[];
  originalInputResult: GradedToken[];
  // 0–100: (correct + half of near) / units in the transcript
  completionPercentage: number;
  // Comparable units (words; CJK characters) in the transcript: what a sentence weighs
  units: number;
}

interface Unit {
  key: string;
  token: number;
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SYLLABIC = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

const CONTRACTIONS: Record<string, string> = {
  "can't": "can not",
  cannot: "can not",
  "won't": "will not",
  "shan't": "shall not",
  "let's": "let us",
};
// 's is only expanded after these: elsewhere it is usually possessive
const IS_CONTRACTED = new Set(["it", "he", "she", "that", "there", "here", "what", "where", "who", "how"]);
const SUFFIXES: [string, string][] = [
  ["n't", " not"],
  ["'re", " are"],
  ["'ve", " have"],
  ["'ll", " will"],
  ["'m", " am"],
  ["'d", " would"],
];

const expandContraction = (word: string): string => {
  if (CONTRACTIONS[word]) return CONTRACTIONS[word];
  for (const [suffix, expansion] of SUFFIXES) {
    if (word.endsWith(suffix) && word.length > suffix.length) return word.slice(0, -suffix.length) + expansion;
  }
  if (word.endsWith("'s") && IS_CONTRACTED.has(word.slice(0, -2))) return `${word.slice(0, -2)} is`;
  return word;
};

// The comparable units of one token: lower-cased words without punctuation, contractions and
// numbers spelled out, hyphenated words split; CJK and Hangul one character each
const unitKeys = (token: string, english: boolean): string[] => {
  if (english) {
    const number = numericKeys(token.toLowerCase());
    if (number) return number;
  }
  const keys: string[] = [];
  for (const part of token.toLowerCase().split(/[-‐‑–—/]+/)) {
    if (english && part !== token.toLowerCase()) {
      const number = numericKeys(part);
      if (number) {
        keys.push(...number);
        continue;
      }
    }
    const word = part.replace(/[^\p{L}\p{N}\p{M}']/gu, "").replace(/^'+|'+$/g, "");
    if (!word) continue;
    if (SYLLABIC.test(word)) {
      // Latin letters mixed into CJK text stay together as a word
      for (const piece of word.match(/[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|./gsu)!) {
        if (SYLLABIC.test(piece)) keys.push(piece);
        else keys.push(...unitKeys(piece, false));
      }
      continue;
    }
    // café = cafe, naïve = naive
    const plain = word.normalize("NFD").replace(/\p{M}/gu, "");
    for (const expanded of expandContraction(plain).split(" ")) {
      const bare = expanded.replace(/'/g, "");
      if (bare) keys.push(...smallNumberKeys(bare));
    }
  }
  return keys;
};

// Display tokens split on spaces; Chinese and Japanese (written without spaces) one character
// each, with runs of Latin letters or digits kept whole
const tokenize = (text: string) => {
  const english = !SYLLABIC.test(text);
  const tokens: string[] = [];
  const units: Unit[] = [];
  const add = (token: string) => {
    const index = tokens.push(token) - 1;
    for (const key of unitKeys(token, english)) units.push({ key, token: index });
  };
  const prepared = text.normalize("NFKC").replace(/[’‘`´ʼ]/g, "'");
  for (const chunk of prepared.split(/\s+/).filter(Boolean)) {
    if (CJK.test(chunk)) chunk.match(/[\p{Script=Latin}\p{N}'-]+|./gsu)!.forEach(add);
    else add(chunk);
  }
  return { tokens, units: english ? normalizeSpokenNumbers(units, tokens) : units };
};

const editDistance = (a: string[], b: string[]): number => {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
};

// A close misspelling: "pajama"/"pajamas", "their"/"there", "walk"/"walked". Short words only
// when one starts with the other ("car"/"cars"); single CJK characters never.
export const isNear = (a: string, b: string): boolean => {
  if (a === b) return false;
  if (SYLLABIC.test(a) || SYLLABIC.test(b)) return false;
  const x = Array.from(a);
  const y = Array.from(b);
  const longest = Math.max(x.length, y.length);
  if (longest <= 3) return Math.min(x.length, y.length) >= 2 && (a.startsWith(b) || b.startsWith(a));
  return 1 - editDistance(x, y) / longest >= 0.6;
};

const NEAR_COST = 0.5;

// Align the units in order (Levenshtein over words); near substitutions cost less than unrelated
// ones so a misspelt word pairs with the word it was meant to be
const align = (expected: string[], actual: string[], english: boolean) => {
  const n = expected.length;
  const m = actual.length;
  const cost = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) cost[0][j] = j;
  const substitution = (i: number, j: number) =>
    expected[i] === actual[j] ? 0 : isNear(expected[i], actual[j]) ? NEAR_COST : 1;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      cost[i][j] = Math.min(
        cost[i - 1][j - 1] + substitution(i - 1, j - 1),
        cost[i - 1][j] + 1,
        cost[i][j - 1] + 1
      );
    }
  }
  const expectedStatus = new Array<GradeStatus>(n).fill("missing");
  const actualStatus = new Array<GradeStatus>(m).fill("extra");
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const step = substitution(i - 1, j - 1);
      if (cost[i][j] === cost[i - 1][j - 1] + step) {
        if (step < 1) {
          const status = step === 0 ? "correct" : "near";
          expectedStatus[i - 1] = status;
          actualStatus[j - 1] = status;
        }
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) i--;
    else j--;
  }
  // Repetitions remain free. An extra quantity, unit or negation can turn an
  // otherwise exact answer into a different claim (e.g. 20 vs 21, can vs cannot).
  if (english && !expectedStatus.some((s) => s !== "correct")) {
    let matched = 0;
    actualStatus.forEach((status, index) => {
      if (status !== "extra") {
        matched++;
        return;
      }
      if (changesMeaning(actual, index)) {
        const at = numericWord(expected[matched] ?? "") ? matched : Math.max(0, matched - 1);
        if (at < n) expectedStatus[at] = "missing";
      }
    });
  }
  return { expectedStatus, actualStatus };
};

// A token is correct when all its units are, wrong when none are close, near otherwise
const tokenResults = (tokens: string[], units: Unit[], statuses: GradeStatus[], wrong: GradeStatus) => {
  const perToken = tokens.map(() => [] as GradeStatus[]);
  units.forEach((unit, index) => perToken[unit.token].push(statuses[index]));
  return tokens.map((word, index): GradedToken => {
    const list = perToken[index];
    const status: GradeStatus = list.every((s) => s === "correct")
      ? "correct"
      : list.every((s) => s === wrong)
      ? wrong
      : "near";
    return { word, status, isCorrect: status === "correct" };
  });
};

export const gradeAnswer = (input: string, transcript: string): Grade => {
  const expected = tokenize(transcript);
  const actual = tokenize(input);
  const { expectedStatus, actualStatus } = align(
    expected.units.map((u) => u.key),
    actual.units.map((u) => u.key),
    !SYLLABIC.test(transcript) && !SYLLABIC.test(input)
  );
  const credit = expectedStatus.reduce((sum, s) => sum + (s === "correct" ? 1 : s === "near" ? 0.5 : 0), 0);
  return {
    transcriptResult: tokenResults(expected.tokens, expected.units, expectedStatus, "missing"),
    originalInputResult: tokenResults(actual.tokens, actual.units, actualStatus, "extra"),
    completionPercentage: expected.units.length ? (credit / expected.units.length) * 100 : 100,
    units: expected.units.length,
  };
};

// The transcript words the answer got wrong or only nearly right, lower-cased, without punctuation
export const missedWords = (grade: Grade): string[] =>
  grade.transcriptResult
    .filter((token) => !token.isCorrect)
    .map((token) => token.word.normalize("NFKC").toLowerCase().replace(/[’‘`´ʼ]/g, "'"))
    .map((word) => word.replace(/[^\p{L}\p{N}\p{M}'-]/gu, "").replace(/^['-]+|['-]+$/g, ""))
    .filter((word) => word.length > 0);

export interface DictationProgress {
  // 0–100: share of the dictation answered. 100 only once every sentence is answered.
  completion: number;
  // 0–100: credit earned on the answered sentences
  accuracy: number;
}

// Progress over a whole dictation. Each sentence weighs its units, so a long sentence counts for
// more than a short one in every language (CJK text has no spaces to count words by).
export const dictationProgress = (sentences: { transcript: string; userInput?: string }[]): DictationProgress => {
  let total = 0;
  let answered = 0;
  let credit = 0;
  let unanswered = 0;
  for (const sentence of sentences) {
    const typed = sentence.userInput?.trim();
    const grade = typed ? gradeAnswer(typed, sentence.transcript) : null;
    // Punctuation-only lines still have to be answered
    const weight = Math.max(grade ? grade.units : tokenize(sentence.transcript).units.length, 1);
    total += weight;
    if (!grade) {
      unanswered++;
      continue;
    }
    answered += weight;
    credit += (weight * grade.completionPercentage) / 100;
  }
  if (!total) return { completion: 0, accuracy: 0 };
  return {
    // Rounding must not reach 100 while a sentence is left
    completion: unanswered ? Math.min(99, Math.round((answered / total) * 100)) : 100,
    accuracy: answered ? Math.round((credit / answered) * 100) : 0,
  };
};
