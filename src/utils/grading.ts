// Grades a dictation answer against the original sentence, the way speech recognition is scored
// (WER): both texts are normalized into comparable units, aligned in order by edit distance, and
// each unit is marked correct, near (a close form, half credit), missing or extra.
// Chinese and Japanese are compared character by character, Korean by syllable.

import { changesMeaning, normalizeSpokenNumbers, numericKeys, numericWord, smallNumberKeys } from "./englishNumbers.ts";
import {
  EUROPEAN, europeanKeys, groupedFigures, isEuropean, isNumberWord, sameNumber, type EuropeanLanguage,
} from "./europeanLanguages.ts";

export type GradeStatus = "correct" | "near" | "missing" | "extra";

export interface GradedToken {
  // As written in the original text (punctuation included)
  word: string;
  // Transcript tokens: correct, near or missing. Input tokens: correct, near or extra.
  // Tokens with nothing to compare (pure punctuation) count as correct.
  status: GradeStatus;
  isCorrect: boolean;
}

export interface GradeEdit {
  // Display tokens on each side of one difference. Empty on the missing side.
  expected: number[];
  actual: number[];
  kind: "missing" | "extra" | "replacement" | "near";
}

export interface Grade {
  edits: GradeEdit[];
  transcriptResult: GradedToken[];
  originalInputResult: GradedToken[];
  // 0–100: correct + half of near, less insertions, divided by transcript units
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
];

const expandContraction = (word: string): string => {
  if (Object.prototype.hasOwnProperty.call(CONTRACTIONS, word)) return CONTRACTIONS[word];
  // Keep ambiguous forms until the following verb is known. Recursive expansion also covers
  // contractions like "couldn't've" and "I'd've".
  if (word.endsWith("'d") && word.length > 2) return word.slice(0, -2) + " @d";
  for (const [suffix, expansion] of SUFFIXES) {
    if (word.endsWith(suffix) && word.length > suffix.length) {
      const root = word.slice(0, -suffix.length);
      return (suffix === "'ve" ? expandContraction(root) : root) + expansion;
    }
  }
  if (word.endsWith("'s") && IS_CONTRACTED.has(word.slice(0, -2))) return `${word.slice(0, -2)} @s`;
  return word;
};

// These are scoring alternatives only when the subtitle or the answer was actually contracted.
// Never equate a fully written "had" with "would", or "is" with "has".
const PARTICIPLES = new Set((
  "arisen been become begun bitten blown broken brought built bought caught chosen come cost cut dealt done drawn driven " +
  "drunk eaten fallen felt found flown forgotten forgiven frozen given gone got gotten grown had heard held hidden hit " +
  "hurt kept known laid led left lent let lost made meant met paid put read ridden risen run said seen sent set shown shut " +
  "slept sold spoken spent stood stolen struck swum taken taught thought told understood worn won written"
).split(" "));
const BASE_OR_PARTICIPLE = new Set("become come cost cut hit hurt let put read run set shut".split(" "));
const INTERVENING = new Set(["already", "always", "ever", "finally", "just", "never", "not", "once", "only", "really", "recently", "still", "yet"]);

function resolveAuxiliaries(units: Unit[], tokens: string[]) {
  const resolved: Unit[] = [];
  units.forEach((unit, i) => {
    resolved.push(unit);
    // Noun + 's is usually possessive. Expand it only in clear predicate contexts.
    const nounS = unit.key !== "@s" && unit.key.endsWith("s") && /^[a-z]+'s[.!?,]?$/i.test(tokens[unit.token]);
    if (unit.key !== "@d" && unit.key !== "@s" && !nounS) return;
    let j = i + 1;
    while (j < units.length && (INTERVENING.has(units[j].key) || units[j].key.endsWith("ly"))) j++;
    const next = units[j]?.key ?? "";
    const participle = PARTICIPLES.has(next) || /^.{2,}ed$/.test(next);
    if (nounS) {
      if (!["a", "an", "the", "been", "here", "there"].includes(next)) return;
      unit.key = unit.key.slice(0, -1);
      resolved.push({ token: unit.token, key: next === "been" ? "has" : "is" });
    } else if (unit.key === "@d") {
      unit.key = BASE_OR_PARTICIPLE.has(next) ? "@had/would" : participle || next === "better" ? "had" : "would";
    } else {
      // "He's gone" can stand for "he has gone" or "he is gone".
      unit.key = next === "been" || next === "had" ? "has" : participle ? "@is/has" : "is";
    }
  });
  return resolved;
}

const alternative = (key: string, other: string) =>
  (key === "@is/has" && (other === "is" || other === "has")) ||
  (key === "@had/would" && (other === "had" || other === "would"));
const sameUnit = (a: string, b: string, european?: EuropeanLanguage) =>
  a === b || (european ? sameNumber(a, b, european) : alternative(a, b) || alternative(b, a));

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
const tokenize = (text: string, european?: EuropeanLanguage) => {
  const english = !SYLLABIC.test(text);
  const tokens: string[] = [];
  const units: Unit[] = [];
  const add = (token: string) => {
    const index = tokens.push(token) - 1;
    for (const key of unitKeys(token, english)) units.push({ key, token: index });
  };
  const prepared = text.normalize("NFKC").replace(/[’‘`´ʼ]/g, "'");
  // English contractions, auxiliaries and number words do not apply to German, Spanish or French
  if (european) {
    const words = prepared.split(/\s+/).filter(Boolean);
    const grouped = groupedFigures(words, european);
    words.forEach((word, token) => {
      for (const key of europeanKeys(grouped.get(token) ?? word, european)) units.push({ key, token });
    });
    return { tokens: words, units };
  }
  for (const chunk of prepared.split(/\s+/).filter(Boolean)) {
    if (CJK.test(chunk)) chunk.match(/[\p{Script=Latin}\p{N}'-]+|./gsu)!.forEach(add);
    else add(chunk);
  }
  const resolved = resolveAuxiliaries(units, tokens);
  return { tokens, units: english ? normalizeSpokenNumbers(resolved, tokens) : resolved };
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

// A different number or date can share most of its letters with the original.
// Do not award spelling credit for a different known value.
const CALENDAR = new Set((
  "monday tuesday wednesday thursday friday saturday sunday january february march april may june july august " +
  "september october november december yesterday today tomorrow"
).split(" "));

// A similar written form: "pajama"/"pajamas", "their"/"there", "walk"/"walked". Short words only
// when one starts with the other ("car"/"cars"); single CJK characters never.
export const isNear = (a: string, b: string, european?: EuropeanLanguage): boolean => {
  const number = (word: string) => european ? isNumberWord(word, european) : numericWord(word);
  if (a === b || (number(a) && number(b)) || (CALENDAR.has(a) && CALENDAR.has(b))) return false;
  if ((a.startsWith("increas") && b.startsWith("decreas")) || (a.startsWith("decreas") && b.startsWith("increas"))) return false;
  if (SYLLABIC.test(a) || SYLLABIC.test(b)) return false;
  const x = Array.from(a);
  const y = Array.from(b);
  const longest = Math.max(x.length, y.length);
  if (longest <= 3) return Math.min(x.length, y.length) >= 2 && (a.startsWith(b) || b.startsWith(a));
  if (Math.min(x.length, y.length) / longest < 0.6) return false;
  return 1 - editDistance(x, y) / longest >= 0.6;
};

const NEAR_COST = 0.5;

// Align the units in order (Levenshtein over words); near substitutions cost less than unrelated
// ones so a misspelt word pairs with the word it was meant to be
type Side = ReturnType<typeof tokenize>;
type AlignedPair = { expected?: number; actual?: number; kind: GradeEdit["kind"] | "correct" };

const align = (expected: string[], actual: string[], european?: EuropeanLanguage) => {
  const n = expected.length;
  const m = actual.length;
  const cost = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) cost[0][j] = j;
  const substitution = (i: number, j: number) =>
    sameUnit(expected[i], actual[j], european) ? 0 : isNear(expected[i], actual[j], european) ? NEAR_COST : 1;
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
  const pairs: AlignedPair[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const step = substitution(i - 1, j - 1);
      if (cost[i][j] === cost[i - 1][j - 1] + step) {
        pairs.push({ expected: i - 1, actual: j - 1, kind: step === 0 ? "correct" : step < 1 ? "near" : "replacement" });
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
    if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) pairs.push({ expected: --i, kind: "missing" });
    else pairs.push({ actual: --j, kind: "extra" });
  }
  return { expectedStatus, actualStatus, pairs: pairs.reverse() };
};

// Collapse aligned units belonging to a single display token before labelling differences.
// E.g. "can" vs "can't" shares a matched unit and an inserted "not". Treat it as one
// substitution. Never mark the adjacent matched word as missing to charge for an insertion.
function collectEdits(expected: Side, actual: Side, pairs: AlignedPair[], european?: EuropeanLanguage) {
  const edits: GradeEdit[] = [];
  const actualKeys = actual.units.map((unit) => unit.key);
  let insertions = 0;
  let group: GradeEdit | undefined;
  let changed = false;
  const finish = () => {
    if (!group || !changed) return;
    if (!group.expected.length) group.kind = "extra";
    else if (!group.actual.length) group.kind = "missing";
    edits.push(group);
  };
  for (const pair of pairs) {
    const a = pair.expected === undefined ? undefined : expected.units[pair.expected].token;
    const b = pair.actual === undefined ? undefined : actual.units[pair.actual].token;
    if (pair.kind === "extra" && pair.actual !== undefined) {
      const i = pair.actual;
      const repeated = actualKeys[i] === actualKeys[i - 1] || actualKeys[i] === actualKeys[i + 1];
      // A harmless immediate repetition can keep full credit. A repeated digit in
      // a decimal, for example, may change the value.
      const matters = european
        ? isNumberWord(actualKeys[i], european) || EUROPEAN[european].negation.has(actualKeys[i])
        : changesMeaning(actualKeys, i);
      if (repeated && !matters) continue;
      insertions++;
    }
    if (!group || ((a === undefined || !group.expected.includes(a)) && (b === undefined || !group.actual.includes(b)))) {
      finish();
      group = { expected: [], actual: [], kind: "near" };
      changed = false;
    }
    if (a !== undefined && !group.expected.includes(a)) group.expected.push(a);
    if (b !== undefined && !group.actual.includes(b)) group.actual.push(b);
    if (pair.kind !== "correct") {
      changed = true;
      if (pair.kind !== "near") group.kind = "replacement";
    }
  }
  finish();
  return { edits, insertions };
}

// "front line" and "frontline" sound the same. When one side writes as one word exactly what the other
// writes as two, compare them as two, so the space costs nothing.
const splitJoined = (units: Unit[], other: Unit[]): Unit[] => {
  const written = new Set(other.map((unit) => unit.key));
  const joined = new Map<string, [string, string]>();
  other.forEach((unit, i) => {
    const next = other[i + 1];
    if (!next || next.token === unit.token) return;
    if (/^[a-z]{2,}$/.test(unit.key) && /^[a-z]{2,}$/.test(next.key)) joined.set(unit.key + next.key, [unit.key, next.key]);
  });
  return units.flatMap((unit) => {
    const parts = written.has(unit.key) ? undefined : joined.get(unit.key);
    return parts ? parts.map((key) => ({ key, token: unit.token })) : [unit];
  });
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

// `language`: the video's, when known. German, Spanish and French are scored by their own rules, any other
// by what the script shows.
export const gradeAnswer = (input: string, transcript: string, language?: string): Grade => {
  const european = isEuropean(language) ? language : undefined;
  const expected = tokenize(transcript, european);
  const actual = tokenize(input, european);
  // German compounds are a spelling rule of their own
  if (!european) {
    const [left, right] = [expected.units, actual.units];
    expected.units = splitJoined(left, right);
    actual.units = splitJoined(right, left);
  }
  const { expectedStatus, actualStatus, pairs } = align(
    expected.units.map((u) => u.key),
    actual.units.map((u) => u.key),
    european
  );
  const { edits, insertions } = collectEdits(expected, actual, pairs, european);
  const credit = expectedStatus.reduce((sum, s) => sum + (s === "correct" ? 1 : s === "near" ? 0.5 : 0), 0);
  return {
    edits,
    transcriptResult: tokenResults(expected.tokens, expected.units, expectedStatus, "missing"),
    originalInputResult: tokenResults(actual.tokens, actual.units, actualStatus, "extra"),
    completionPercentage: expected.units.length ? (Math.max(0, credit - insertions) / expected.units.length) * 100 : 100,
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
export const dictationProgress = (
  sentences: { transcript: string; userInput?: string }[], language?: string
): DictationProgress => {
  let total = 0;
  let answered = 0;
  let credit = 0;
  let unanswered = 0;
  for (const sentence of sentences) {
    const typed = sentence.userInput?.trim();
    const grade = typed ? gradeAnswer(typed, sentence.transcript, language) : null;
    // Punctuation-only lines still have to be answered
    const weight = Math.max(grade ? grade.units : tokenize(sentence.transcript, isEuropean(language) ? language : undefined).units.length, 1);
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
