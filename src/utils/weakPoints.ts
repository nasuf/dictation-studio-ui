// Diagnose differences in the submitted text. Listening, memory and spelling can all produce
// the same difference, so no category claims to know the learner's cause.
import { gradeAnswer, type Grade, type GradeEdit, type GradedToken } from "./grading.ts";
import { DIFFERENCE_CAUSES, diagnoseDifferences, inGap, wordDifferences, type DifferenceCause } from "./differenceCauses.ts";
import { numericWord } from "./englishNumbers.ts";
import {
  EUROPEAN, fold, isElided, isEuropean, isInflected, isNumberWord, sameEuropeanStem, type EuropeanLanguage,
} from "./europeanLanguages.ts";
import { CONTRACTION, ENDING, FUNCTION_WORDS, cleanWord as clean, isLatinWord as latin, sameStem } from "./wordForms.ts";

export type WeakPointKey =
  | "functionWords" | "wordEndings" | "contractions" | "numbers" | "nearMisses" | "longWords" | "fastSentences"
  | "direction" | "negation" | "degree" | "relations" | "time" | "entities";

export interface SentenceAttempt {
  transcript: string;
  userInput?: string;
  start: number;
  end: number;
  // The video's language, when known: see gradeAnswer
  language?: string;
}

export interface WrongSentence {
  index: number;
  correct: string;
  typed: string;
  score: number;
  keys: WeakPointKey[];
  impact: boolean;
}

export interface DictationAnalysis {
  answered: number;
  accuracy: number;
  // Counts of individual differences for the answer review. 'fastSentences' is counted per sentence.
  weakPoints: { key: WeakPointKey; count: number; missed: number; examples: string[] }[];
  // Sentence counts. Each sentence contributes at most once per skill, including correct answers.
  skills: Record<string, { total: number; errors: number }>;
  // Single words. Those inside a stretch left out are not among them.
  leftOut: number;
  writtenWrong: number;
  wrong: WrongSentence[];
  // Sentences with a large part left out, and the accuracy of the others
  unfinished: number;
  finishedAccuracy: number | null;
  causes: { key: DifferenceCause; indexes: number[] }[];
}

// What the reports measure about one answer. Words are counted only where the learner wrote something:
// a stretch that was left out says nothing about the skill of each word inside it.
export interface AnswerDetails {
  // Words in the original, in stretches left out, and matched
  words: number;
  gap: number;
  ok: number;
  // False when a large part of the sentence was left out
  done: boolean;
  // Per skill: words matched and words attempted
  skills: Partial<Record<WeakPointKey, [number, number]>>;
  causes: DifferenceCause[];
}

export interface SentenceDiagnosis {
  score: number;
  words: {
    word: string;
    typed?: string;
    kind: GradeEdit["kind"];
    key: WeakPointKey | null;
    missed: boolean;
    impact: boolean;
    // Inside a stretch left out
    gap?: boolean;
  }[];
  fast: boolean;
}

// The listening advice for a skill. Two of them explain English forms, so other languages with endings and
// short forms have their own.
export const tipKey = (key: string, language?: string) =>
  `sentenceTip_${key}${isEuropean(language) && (key === "wordEndings" || key === "contractions") ? "_general" : ""}`;

const ROLE_WORDS = new Set("i me my we us our they them their you your he him his she her it its".split(" "));
const MODALS = new Set("may might must could should would can will shall".split(" "));
const FAST_WPM = 180;
// German writes compounds as one word, so long ones are ordinary there
const LONG: Record<EuropeanLanguage, number> = { de: 11, es: 9, fr: 9 };
const MAX_EXAMPLES = 3;
// Above this share left out, a sentence is unfinished rather than misheard
const GAP_SHARE = 0.4;

// These cues mark a possible change in meaning, never a judgement of comprehension.
// Keep the sets deliberately small. Common modals, pronouns and prepositions are too
// ambiguous to flag as a serious change merely because one is absent.
const CUES: [WeakPointKey, Set<string>][] = [
  ["negation", new Set("no not never neither nor none nobody nothing nowhere cannot without hardly rarely".split(" "))],
  ["time", new Set((
    "monday tuesday wednesday thursday friday saturday sunday january february march april june july august " +
    "september october november december yesterday today tomorrow tonight noon midnight morning afternoon evening " +
    "weekend weekly monthly annually early late earlier later soon now then already"
  ).split(" "))],
  ["direction", new Set((
    "up down north south east west above below rise rises rose risen rising fall falls fell fallen falling " +
    "increase increased increases increasing decrease decreased decreases decreasing gain gained lose lost " +
    "accept accepted reject rejected approve approved deny denied allow allowed forbid forbidden win won " +
    "higher lower more less fewer ahead behind"
  ).split(" "))],
  ["degree", new Set((
    "only all every always almost nearly completely exactly approximately entirely most least many few several " +
    "some much enough extremely probably certainly possibly definitely barely"
  ).split(" "))],
  ["relations", new Set((
    "because therefore although though despite however unless until before after while whereas instead except " +
    "otherwise either whether since during between"
  ).split(" "))],
];
const EAST_ASIAN_CUES: [WeakPointKey, RegExp][] = [
  ["negation", /ない|なかった|ません|ずに|なくて|不是|没有|沒有|从未|從未|[不没沒無无未别別]|않|없|못|아니/gu],
  ["time", /[昨今明前后後翌]天|[昨今明翌]日|明後日|午前|午後|先週|来週|明年|去年|[年月時时秒]|어제|오늘|내일|오전|오후/gu],
  ["numbers", /[〇零一二两兩三四五六七八九十百千万萬億亿兆半]+|[0-9]+/gu],
  ["direction", /増加|增加|減少|减少|上昇|上升|下降|下落|増え|減っ|증가|감소|상승|하락/gu],
  ["degree", /只有|仅仅|僅僅|非常|大約|大约|ほとんど|だけ|すべて|少し|모두|거의|매우/gu],
  ["relations", /但是|因为|因為|所以|如果|除非|然而|之前|之后|之後|しかし|だから|けれど|ながら|하지만|그래서|때문/gu],
];

const EUROPEAN_CUES = ["negation", "time", "direction", "degree", "relations"] as const;

function europeanCues(tokens: GradedToken[], language: EuropeanLanguage) {
  const tags = new Map<number, WeakPointKey>();
  tokens.forEach(({ word }, i) => {
    const form = fold(clean(word));
    if (/[%$£€¥°]/.test(form) || form.split("-").some((part) => isNumberWord(part, language))) return tags.set(i, "numbers");
    const cue = EUROPEAN_CUES.find((key) => EUROPEAN[language][key].has(form));
    if (cue) tags.set(i, cue);
    // Every German noun has a capital, so it says nothing about names there
    else if (language !== "de" && i > 0 && !/[.!?…]$/.test(tokens[i - 1].word) && /^\p{Lu}\p{L}+$/u.test(word.replace(/[.,!?]+$/, "")) &&
      !EUROPEAN[language].functionWords.has(form)) tags.set(i, "entities");
  });
  return tags;
}

function meaningCues(tokens: GradedToken[], language?: string) {
  if (isEuropean(language)) return europeanCues(tokens, language);
  const tags = new Map<number, WeakPointKey>();
  tokens.forEach(({ word }, i) => {
    const form = clean(word);
    if (numericWord(form) || /[%$£€¥°]/.test(form) || form.split("-").some((part) => numericWord(part))) {
      tags.set(i, "numbers");
    } else if (form === "안") tags.set(i, "negation");
    else if (form === "may" && word.startsWith("May") && (i > 0 || /\d/.test(tokens[i + 1]?.word ?? ""))) tags.set(i, "time");
    else if (form.includes("n't")) tags.set(i, "negation");
    else {
      const cue = CUES.find(([, words]) => words.has(form));
      if (cue) tags.set(i, cue[0]);
      // A capital after a full stop only starts a sentence
      else if (i > 0 && !/[.!?…:]["'”’)]*$/.test(tokens[i - 1].word) && !FUNCTION_WORDS.has(form) && !CONTRACTION.test(form) && /^[A-Z][A-Za-z]+$/.test(word.replace(/[.,!?]$/, ""))) {
        tags.set(i, "entities");
      }
    }
  });
  // CJK display tokens are single characters, so inspect spans for multi-character cues.
  const text = tokens.map((token) => token.word).join("");
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)) {
    const offsets = tokens.flatMap(({ word }, i) => Array<number>(word.length).fill(i));
    for (const [key, pattern] of EAST_ASIAN_CUES) {
      for (const match of text.matchAll(pattern)) {
        const start = match.index!;
        for (let i = start; i < start + match[0].length; i++) tags.set(offsets[i], key);
      }
    }
  }
  return tags;
}

function europeanCategory(word: string, typed: string | undefined, kind: GradeEdit["kind"], language: EuropeanLanguage): WeakPointKey | null {
  const form = fold(word);
  if (isElided(word, language)) return "contractions";
  if (EUROPEAN[language].functionWords.has(form)) return "functionWords";
  if (typed && sameEuropeanStem(form, fold(typed), language)) return "wordEndings";
  if (kind === "near") return "nearMisses";
  return !form.includes(" ") && form.replace(/['-]/g, "").length >= LONG[language] ? "longWords" : null;
}

function category(word: string, typed: string | undefined, kind: GradeEdit["kind"], language?: string): WeakPointKey | null {
  if (isEuropean(language)) return europeanCategory(word, typed, kind, language);
  if (!latin(word)) return null;
  if (CONTRACTION.test(word)) return "contractions";
  if (FUNCTION_WORDS.has(word)) return "functionWords";
  if (typed && sameStem(word, typed)) return "wordEndings";
  if (kind === "near") return "nearMisses";
  return word.replace(/['-]/g, "").length >= 8 ? "longWords" : null;
}

function fastSpeech(sentence: SentenceAttempt) {
  const seconds = sentence.end - sentence.start;
  const size = (isEuropean(sentence.language)
    ? sentence.transcript.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)
    : sentence.transcript.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g))?.length ?? 0;
  return seconds >= 0.5 && size >= 4 && (size / seconds) * 60 >= FAST_WPM;
}

function inspect(sentence: SentenceAttempt, grade: Grade, answered: boolean) {
  const european = isEuropean(sentence.language) ? sentence.language : undefined;
  const roles = european ? EUROPEAN[european].roles : ROLE_WORDS;
  const modals = european ? EUROPEAN[european].modals : MODALS;
  const listed = (words: Set<string>, form: string) => words.has(european ? fold(form) : form);
  const reference = meaningCues(grade.transcriptResult, european);
  const response = meaningCues(grade.originalInputResult, european);
  const opportunities = new Set<WeakPointKey>(reference.values());
  grade.transcriptResult.forEach(({ word }) => {
    const form = clean(word);
    if (european) {
      const bare = fold(form);
      if (!/^\p{Script=Latin}/u.test(bare) || isNumberWord(bare, european)) return;
      if (EUROPEAN[european].functionWords.has(bare)) opportunities.add("functionWords");
      if (roles.has(bare)) opportunities.add("relations");
      if (modals.has(bare)) opportunities.add("degree");
      if (isElided(form, european)) opportunities.add("contractions");
      if (bare.length >= 4) opportunities.add("nearMisses");
      if (bare.length >= LONG[european]) opportunities.add("longWords");
      if (isInflected(bare, european)) opportunities.add("wordEndings");
      return;
    }
    if (!latin(form)) return;
    if (FUNCTION_WORDS.has(form)) opportunities.add("functionWords");
    if (ROLE_WORDS.has(form)) opportunities.add("relations");
    if (MODALS.has(form)) opportunities.add("degree");
    if (CONTRACTION.test(form)) opportunities.add("contractions");
    if (form.length >= 4) opportunities.add("nearMisses");
    if (form.length >= 8) opportunities.add("longWords");
    if (form.length >= 4 && ENDING.test(form) && !/(?:ss|us|is)$/.test(form)) opportunities.add("wordEndings");
  });
  const quick = fastSpeech(sentence);
  if (quick) opportunities.add("fastSentences");
  const errors = new Set<WeakPointKey>();
  const words: SentenceDiagnosis["words"] = [];
  const gaps = inGap(grade);
  // 昨日 written きのう was understood: it costs points, but says nothing against the learner's time words
  const respelled = new Set((answered ? wordDifferences(grade, sentence.language) : null)?.flatMap(({ cause, tokens }) =>
    cause === "spelling" ? tokens : []));
  const contrasts = new Map<number, WeakPointKey>();
  const endings = new Set<number>();
  const inserted: WeakPointKey[] = [];
  const phrase = (tokens: GradedToken[], indexes: number[]) =>
    indexes.map((index) => clean(tokens[index].word)).filter(Boolean).join(" ");
  if (answered) {
    for (const edit of grade.edits) {
      const expected = phrase(grade.transcriptResult, edit.expected);
      const typed = phrase(grade.originalInputResult, edit.actual) || undefined;
      const word = expected || typed;
      if (!word) continue;
      const cues = [
        ...edit.expected.map((index) => reference.get(index)),
        // A capital the learner typed is not a name that was missed
        ...edit.actual.map((index) => response.get(index)).filter((key) => key !== "entities"),
      ];
      const contrast = typed && expected !== typed && listed(roles, expected) && listed(roles, typed) ? "relations"
        : typed && expected !== typed && listed(modals, expected) && listed(modals, typed) ? "degree" : null;
      const cue = cues.find((key) => key === "negation") ?? cues.find(Boolean) ?? contrast;
      const key = cue ?? category(word, typed, edit.kind, european);
      // A number or time replaced by another can look similar on the page.
      const kind = cue && edit.kind === "near" ? "replacement" : edit.kind;
      const gap = edit.expected.length > 0 && edit.expected.every((index) => gaps.has(index));
      words.push({ word, typed, key, kind, missed: kind === "missing", impact: !!cue, ...(gap && { gap }) });
      if (gap || (edit.expected.length > 0 && edit.expected.every((index) => respelled.has(index)))) continue;
      if (key) errors.add(key);
      edit.expected.forEach((index) => {
        if (contrast) contrasts.set(index, contrast);
        if (key === "wordEndings") endings.add(index);
      });
      if (cue && !edit.expected.length) inserted.push(cue);
    }
  }
  const details = answerDetails();
  const fast = answered && quick && grade.completionPercentage < 80;
  if (fast) errors.add("fastSentences");
  // Inserted cues (e.g. adding "not") also create an opportunity for the skill.
  for (const key of errors) opportunities.add(key);
  const score = grade.edits.length ? Math.min(99, Math.round(grade.completionPercentage)) : Math.round(grade.completionPercentage);
  return {
    diagnosis: { score, words, fast },
    skills: { keys: [...opportunities], errors: [...errors], impact: words.some((word) => word.impact) },
    details,
  };

  function answerDetails(): AnswerDetails {
    const counts: AnswerDetails["skills"] = {};
    const count = (key: WeakPointKey, matched: boolean) => {
      const entry = (counts[key] ??= [0, 0]);
      entry[1]++;
      if (matched) entry[0]++;
    };
    let total = 0;
    let gap = 0;
    let ok = 0;
    grade.transcriptResult.forEach(({ word, status }, i) => {
      const form = clean(word);
      if (!form) return;
      total++;
      if (gaps.has(i)) {
        gap++;
        return;
      }
      const matched = status === "correct";
      if (matched) ok++;
      if (quick) count("fastSentences", matched);
      const cue = reference.get(i);
      if (cue && sentence.language === "ja") {
        // Japanese is split by character: 昨日 is one time word, not two
        if (i > 0 && reference.get(i - 1) === cue && !gaps.has(i - 1)) return;
        let whole = true;
        for (let j = i; reference.get(j) === cue && !gaps.has(j); j++) whole &&= grade.transcriptResult[j].status === "correct" || respelled.has(j);
        count(cue, whole);
      } else if (cue) count(cue, matched || respelled.has(i));
      const bare = european ? fold(form) : form;
      if (european ? !/^\p{Script=Latin}/u.test(bare) || isNumberWord(bare, european) : !latin(form)) return;
      const functional = (european ? EUROPEAN[european].functionWords : FUNCTION_WORDS).has(bare);
      if (functional) count("functionWords", matched);
      if (cue !== "relations" && roles.has(bare)) count("relations", contrasts.get(i) !== "relations");
      if (cue !== "degree" && modals.has(bare)) count("degree", contrasts.get(i) !== "degree");
      if (european ? isElided(form, european) : CONTRACTION.test(form)) count("contractions", matched);
      if (bare.replace(/['-]/g, "").length >= (european ? LONG[european] : 8)) count("longWords", matched);
      // Endings and spelling can only be judged on a word that was recognized
      const inflected = european ? isInflected(bare, european)
        : form.length >= 4 && ENDING.test(form) && !/(?:ss|us|is)$/.test(form);
      if ((inflected || endings.has(i)) && (matched || endings.has(i))) count("wordEndings", !endings.has(i));
      if (!functional && bare.length >= 4 && !endings.has(i) && (matched || status === "near")) count("nearMisses", matched);
    });
    inserted.forEach((key) => count(key, false));
    return {
      words: total, gap, ok, done: gap < total * GAP_SHARE, skills: counts,
      causes: answered ? diagnoseDifferences(grade, sentence.language) : [],
    };
  }
}

// An unanswered sentence still describes potential practice material, but has no observed errors.
export const sentenceSkills = (sentence: SentenceAttempt) => {
  const typed = sentence.userInput?.trim();
  return inspect(sentence, gradeAnswer(typed || "", sentence.transcript, sentence.language), !!typed).skills;
};

export const measureAnswer = (sentence: SentenceAttempt, grade: Grade) => {
  const { skills, details } = inspect(sentence, grade, !!sentence.userInput?.trim());
  return { ...skills, details };
};

export const diagnoseSentence = (sentence: SentenceAttempt): SentenceDiagnosis | null => {
  const typed = sentence.userInput?.trim();
  if (!typed) return null;
  return inspect(sentence, gradeAnswer(typed, sentence.transcript, sentence.language), true).diagnosis;
};

export const analyzeDictation = (sentences: SentenceAttempt[]): DictationAnalysis => {
  const tally = new Map<WeakPointKey, { count: number; missed: number; examples: string[] }>();
  const add = (key: WeakPointKey, example: string, missed = false) => {
    const entry = tally.get(key) ?? { count: 0, missed: 0, examples: [] };
    entry.count++;
    if (missed) entry.missed++;
    if (example && entry.examples.length < MAX_EXAMPLES && !entry.examples.includes(example)) entry.examples.push(example);
    tally.set(key, entry);
  };

  let answered = 0;
  let leftOut = 0;
  let writtenWrong = 0;
  let words = 0;
  let credit = 0;
  const wrong: WrongSentence[] = [];
  const skills: DictationAnalysis["skills"] = {};
  const causes = new Map<DifferenceCause, number[]>();
  let unfinished = 0;
  let finishedWords = 0;
  let finishedCredit = 0;

  sentences.forEach((sentence, index) => {
    const typed = sentence.userInput?.trim();
    if (!typed) return;
    answered++;
    const grade = gradeAnswer(typed, sentence.transcript, sentence.language);
    const weight = Math.max(grade.units, 1);
    words += weight;
    credit += (weight * grade.completionPercentage) / 100;
    const { diagnosis, skills: observed, details } = inspect(sentence, grade, true);
    if (details.done) {
      finishedWords += weight;
      finishedCredit += (weight * grade.completionPercentage) / 100;
    } else unfinished++;
    details.causes.forEach((cause) => causes.set(cause, [...(causes.get(cause) ?? []), index]));
    // Only skills the written part gave a chance to show
    for (const key of new Set([...(Object.keys(details.skills) as WeakPointKey[]), ...observed.errors])) {
      const skill = (skills[key] ??= { total: 0, errors: 0 });
      skill.total++;
      if (observed.errors.includes(key)) skill.errors++;
    }
    if (grade.completionPercentage >= 100) return;

    wrong.push({ index, correct: sentence.transcript, typed, score: diagnosis.score, keys: observed.errors, impact: observed.impact });
    diagnosis.words.filter(({ gap }) => !gap).forEach(({ key, word, missed }) => {
      if (missed) leftOut++;
      else writtenWrong++;
      if (key) add(key, word, missed);
    });
    if (diagnosis.fast) add("fastSentences", "");
  });

  return {
    answered,
    accuracy: words ? Math.round((credit / words) * 100) : 0,
    skills,
    weakPoints: [...tally.entries()]
      .map(([key, { count, missed, examples }]) => ({ key, count, missed, examples }))
      .sort((a, b) => b.count - a.count),
    leftOut,
    writtenWrong,
    wrong: wrong.sort((a, b) => a.score - b.score),
    unfinished,
    finishedAccuracy: finishedWords ? Math.round((finishedCredit / finishedWords) * 100) : null,
    causes: DIFFERENCE_CAUSES.flatMap((key) => causes.has(key) ? [{ key, indexes: causes.get(key)! }] : [])
      .sort((a, b) => b.indexes.length - a.indexes.length),
  };
};
