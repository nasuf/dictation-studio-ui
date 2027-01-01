// Sorts the differences in Japanese and Korean answers. Both are scored by character, which says nothing about
// what went wrong, so the characters are put back into words here: a particle, a verb with its endings, or another
// word. Chinese has none of these forms and stays as it is.
import type { Grade } from "./grading.ts";
import type { DifferenceCause } from "./differenceCauses.ts";

// `tokens`: where the word is in the transcript
export type WordDifference = { word: string; typed?: string; cause: DifferenceCause; tokens: number[] };

const list = (words: string) => new Set(words.split(" "));
const letter = /[\p{L}\p{N}\p{M}]/u;
const HIRAGANA = /^[\p{Script=Hiragana}ー]+$/u;
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const KANJI = /[\p{Script=Han}々]/u;

// Share of the longer text that both have in the same order
function overlap(a: string[], b: string[]) {
  const longest = Math.max(a.length, b.length);
  if (!longest) return 0;
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next[j] = x === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return row[b.length] / longest;
}

// --- Japanese -------------------------------------------------------------------------------------------------

const PARTICLES = list("は が を に で と も の へ や か ね よ な ぞ さ から まで より だけ しか ほど ので のに けど けれど けれども とか など って " +
  "ばかり くらい ぐらい でも には では とは にも へは よね かな し");
// Written as one segment by the word splitter
const JOINED = /^(こと|とき|もの|ところ|ため|ここ|そこ|どこ|みんな|みなさん|あと)(に|の|が|を|は|で|も|へ|と)$/u;
// What may follow a verb or adjective. The splitter cuts endings into such pieces: 見|ま|した
const ENDINGS = list("ま まし ます ませ ません ました ましょう せん した して する すれ しよう た て って んで んだ った っ たら たり だら だり ったら ない なか なかっ なく " +
  "なけれ ば れ れる れば られ られる せ せる させ させる たい たか たく てい てる でる てき てく ている ちゃ ちゃう ちゃっ しま しまい しまっ しまう いま いる いた います " +
  "う よう しょう ろう そう すぎ すぎる ながら く くて かっ かった くだ さい ください くれ くれる なさい える えて えた いて いた");
const COPULA = /^(?:です|でした|でし|だ|だっ|だった|でしょう|だろう|なら|である)$/u;

type Unit = { from: number; to: number; text: string; kind: "particle" | "ending" | "verb" | "word" };

// Newer than the library types this project compiles against
type Segmenter = { segment(text: string): Iterable<{ segment: string; index: number }> };
const WordSplitter = typeof Intl === "undefined" ? undefined
  : (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: "word" }) => Segmenter }).Segmenter;
let splitter: Segmenter | undefined;

function japaneseUnits(text: string): Unit[] | null {
  if (!WordSplitter) return null;
  splitter ??= new WordSplitter("ja", { granularity: "word" });
  const parts = [...splitter.segment(text)].flatMap(({ segment, index }) => {
    const joined = JOINED.exec(segment);
    return joined ? [{ segment: joined[1], index }, { segment: joined[2], index: index + joined[1].length }] : [{ segment, index }];
  });
  const units: Unit[] = [];
  parts.forEach(({ segment, index }, i) => {
    const last = units.at(-1);
    const touching = last && last.to === index;
    const next = parts[i + 1]?.segment ?? "";
    const add = (kind: Unit["kind"]) => units.push({ from: index, to: index + segment.length, text: segment, kind });
    const extend = (kind: Unit["kind"]) => {
      last!.to = index + segment.length;
      last!.text += segment;
      last!.kind = kind;
    };
    if (!letter.test(segment)) return add("word");
    // で|した is the past of です
    if (touching && last.text === "で" && segment === "した") return extend("ending");
    if (touching && last.kind === "ending" && ENDINGS.has(segment)) return extend("ending");
    if (COPULA.test(segment)) return add("ending");
    if (HIRAGANA.test(segment)) {
      const afterStem = touching && last.kind !== "particle" && letter.test(last.text);
      const stem = afterStem && (last.kind === "verb" || (KANJI.test(last.text) && [...last.text].length === 1) ||
        // 忘れ|て, 食べ|た: the stem already carries its own kana
        /[\p{Script=Han}][\p{Script=Hiragana}]+$/u.test(last.text) || HIRAGANA.test(last.text));
      // か|っ|た belongs to 高かった. A lone か is a question.
      const ending = segment === "か" ? /^っ/.test(next) : segment === "で" ? afterStem && /ん$/.test(last.text)
        : segment === "って" ? stem : segment === "し" ? afterStem && /^(?:て|た|ま|ない|なが|よう)/.test(next)
        : ENDINGS.has(segment) || ([...segment].length === 1 && !PARTICLES.has(segment));
      if (ending && (stem || (afterStem && /^(?:し|す|さ)/.test(segment)))) return extend("verb");
      // し joins reasons after a word, and starts します after a particle
      if (PARTICLES.has(segment) && units.length && (segment !== "し" || afterStem)) return add("particle");
      return add(/^(?:し|い|なり|あり|でき|する|ある|いる|なる|やり|くれ|もら)/.test(segment) ? "verb" : "word");
    }
    // 会|社員
    if (touching && /^\p{Script=Han}$/u.test(last.text) && /^\p{Script=Han}+$/u.test(segment) && !/^[私僕今]$/.test(last.text)) return extend("word");
    add("word");
  });
  return units;
}

const hiragana = (text: string) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
// What is easily missed by ear: long vowels, the small っ and voicing
const loose = (text: string) => hiragana(text).normalize("NFD").replace(/[\u3099\u309Aーっ]/g, "")
  .replace(/[ぁぃぅぇぉゃゅょ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1));

// A kanji may be read with one to three kana, so 病院 can stand for びょういん. Nothing here knows the reading:
// it is only ever reported as a different way of writing.
function sameInKana(kanji: string, kana: string) {
  if (!KANJI.test(kanji) || !KANA.test(kana)) return false;
  const pattern = [...hiragana(kanji)].map((c) => KANJI.test(c) ? "[ぁ-ゖー]{1,4}" : c).join("");
  return new RegExp(`^${pattern}$`, "u").test(hiragana(kana));
}

function japaneseCause(unit: Unit, typed: string): DifferenceCause {
  const word = unit.text;
  if (unit.kind === "particle") return "weak";
  if (unit.kind === "ending") return "ending";
  if (!typed) return "word";
  // 本当に, 時に: a particle the splitter keeps with its word
  if ([...PARTICLES].some((p) => word === typed + p || typed === word + p)) return "weak";
  if (/[\p{Script=Han}]/u.test(word.at(-2) ?? "") && word.slice(0, -1) === typed.slice(0, -1) &&
    PARTICLES.has(word.slice(-1)) && PARTICLES.has(typed.slice(-1))) return "weak";
  // 気持ち, ち: only its last kana are there
  if (KANJI.test(word) && HIRAGANA.test(typed) && word.endsWith(typed)) return "word";
  if (hiragana(word) === hiragana(typed) || sameInKana(word, typed) || sameInKana(typed, word)) return "spelling";
  if (unit.kind === "verb") {
    const stem = /^.*[\p{Script=Han}]|^[\p{Script=Katakana}ー]+/u.exec(word)?.[0] ?? word.slice(0, 1);
    if (typed.startsWith(stem)) return "ending";
    // Only the ending is there: the word itself was missed
    if (word.length > stem.length && word.slice(stem.length).endsWith(typed)) return "word";
  }
  const [a, b] = [[...word], [...typed]];
  const alike = overlap(a, b) * Math.max(a.length, b.length) / Math.max(2, Math.min(a.length, b.length));
  return loose(word) === loose(typed) || alike >= 0.5 ? "sound" : "word";
}

function japaneseDifferences(grade: Grade, gaps: Set<number>, other: (word: string, typed: string) => DifferenceCause) {
  const tokens = grade.transcriptResult;
  const units = japaneseUnits(tokens.map(({ word }) => word).join(""));
  if (!units) return null;
  let at = 0;
  const unitOf = tokens.map(({ word }) => {
    const index = units.findIndex(({ from, to }) => at >= from && at < to);
    at += word.length;
    return index;
  });
  const wrong = new Set<number>();
  // What was typed for each unit, in order
  const typed = units.map(() => [] as number[]);
  const inEdit = { expected: new Set<number>(), actual: new Set<number>() };
  grade.edits.forEach(({ expected, actual }) => {
    expected.forEach((i) => inEdit.expected.add(i));
    actual.forEach((i) => inEdit.actual.add(i));
  });
  const plain = (side: Grade["transcriptResult"], used: Set<number>) =>
    side.flatMap(({ word, status }, i) => !used.has(i) && status === "correct" && letter.test(word) ? [i] : []);
  const same = plain(grade.originalInputResult, inEdit.actual);
  const beside = new Map<number, number>();
  plain(tokens, inEdit.expected).forEach((i, n) => {
    if (same[n] === undefined) return;
    typed[unitOf[i]].push(same[n]);
    beside.set(same[n], unitOf[i]);
  });
  const inserted: number[] = [];
  for (const { expected, actual } of grade.edits) {
    if (!expected.length) { inserted.push(...actual); continue; }
    const unit = unitOf[expected[0]];
    if (!expected.every((i) => gaps.has(i))) expected.forEach((i) => wrong.add(unitOf[i]));
    actual.forEach((i) => { typed[unit].push(i); beside.set(i, unit); });
  }
  const results: (WordDifference & { at: number })[] = [];
  for (const i of inserted) {
    // An extra character belongs to the word it spoils, before or after it
    let before = i - 1;
    while (before >= 0 && !beside.has(before)) before--;
    let after = i + 1;
    while (after < grade.originalInputResult.length && !beside.has(after)) after++;
    const [left, right] = [beside.get(before), beside.get(after)];
    const unit = [left, right].find((u) => u !== undefined && wrong.has(u)) ??
      (left !== undefined && (left === right || units[left].kind === "verb" || units[left].kind === "ending") ? left : undefined);
    const text = grade.originalInputResult[i].word;
    if (unit !== undefined) {
      typed[unit].push(i);
      wrong.add(unit);
    } else if (PARTICLES.has(text)) results.push({ at: units[left ?? right ?? 0]?.to ?? 0, word: "", typed: text, cause: "weak", tokens: [] });
  }
  for (const index of wrong) {
    const unit = units[index];
    if (!unit || !letter.test(unit.text)) continue;
    const answer = typed[index].sort((a, b) => a - b).map((i) => grade.originalInputResult[i].word).join("").replace(/[^\p{L}\p{N}\p{M}ー]/gu, "");
    if (answer === unit.text) continue;
    const cause = /^[A-Za-z' -]+$/.test(unit.text) ? other(unit.text, answer) : japaneseCause(unit, answer);
    // を alone says little: show 映画を with the word it belongs to, if that was right
    const before = units[index - 1];
    const noun = unit.kind === "particle" && before?.to === unit.from && letter.test(before.text) && !wrong.has(index - 1) ? before.text : "";
    results.push({ at: unit.from, word: noun + unit.text, ...(noun + answer && { typed: noun + answer }), cause,
      tokens: unitOf.flatMap((u, i) => u === index ? [i] : []) });
  }
  return results.sort((a, b) => a.at - b.at).map(({ word, typed: answer, cause, tokens: places }) =>
    ({ word, ...(answer && { typed: answer }), cause, tokens: places }));
}

// --- Korean ---------------------------------------------------------------------------------------------------

const INITIALS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
const VOWELS = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"];
const FINALS = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];
type Syllable = [string, string, string];
const syllables = (text: string): Syllable[] => [...text].flatMap((c): Syllable[] => {
  const code = c.charCodeAt(0) - 0xac00;
  return code < 0 || code > 11171 ? [] : [[INITIALS[Math.floor(code / 588)], VOWELS[Math.floor(code % 588 / 28)], FINALS[code % 28]]];
});
const jamo = (text: string) => syllables(text).flat().filter(Boolean);

const SPLIT: Record<string, [string, string]> = {
  ㄳ: ["ㄱ", "ㅅ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["ㄴ", "ㅎ"], ㄺ: ["ㄹ", "ㄱ"], ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"], ㄽ: ["ㄹ", "ㅅ"],
  ㄾ: ["ㄹ", "ㅌ"], ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["ㄹ", "ㅎ"], ㅄ: ["ㅂ", "ㅅ"],
};
const ASPIRATED: Record<string, string> = { ㄱ: "ㅋ", ㄷ: "ㅌ", ㅂ: "ㅍ", ㅈ: "ㅊ", ㅅ: "ㅌ" };
const TENSE: Record<string, string> = { ㄱ: "ㄲ", ㄷ: "ㄸ", ㅂ: "ㅃ", ㅅ: "ㅆ", ㅈ: "ㅉ" };
const SAME_VOWEL: Record<string, string> = { ㅔ: "ㅐ", ㅖ: "ㅐ", ㅒ: "ㅐ", ㅚ: "ㅙ", ㅞ: "ㅙ", ㅢ: "ㅣ" };
const stop = (c: string) => !c ? "" : "ㄱㄲㅋ".includes(c) ? "ㄱ" : "ㄷㅅㅆㅈㅊㅌ".includes(c) ? "ㄷ" : "ㅂㅍ".includes(c) ? "ㅂ" : c;

// Roughly how a word is said: finals carried over, and the usual changes between syllables. Two spellings with
// the same result cannot be told apart by ear.
export function koreanSound(text: string): string {
  const all = syllables(text).map((s) => [...s] as Syllable);
  all.forEach((syllable, i) => {
    const next = all[i + 1];
    let [keep, move] = SPLIT[syllable[2]] ?? ["", syllable[2]];
    if (!syllable[2]) return;
    if (!next) {
      syllable[2] = stop(keep ? (syllable[2] === "ㄺ" ? "ㄱ" : syllable[2] === "ㄻ" ? "ㅁ" : syllable[2] === "ㄿ" ? "ㅂ" : keep) : move === "ㅎ" ? "" : move);
      return;
    }
    if (next[0] === "ㅇ" && move !== "ㅇ") {
      if (move === "ㅎ") next[0] = keep || "ㅇ";
      else next[0] = next[1] === "ㅣ" && move === "ㄷ" ? "ㅈ" : next[1] === "ㅣ" && move === "ㅌ" ? "ㅊ" : keep && move === "ㅅ" ? "ㅆ" : move;
      syllable[2] = move === "ㅎ" ? "" : stop(keep);
      return;
    }
    if (move === "ㅎ" && ASPIRATED[next[0]]) {
      next[0] = next[0] === "ㅅ" ? "ㅆ" : ASPIRATED[next[0]];
      syllable[2] = keep;
      return;
    }
    if (next[0] === "ㅎ" && ASPIRATED[stop(move)]) {
      next[0] = ASPIRATED[move === "ㅈ" ? "ㅈ" : stop(move)];
      syllable[2] = stop(keep);
      return;
    }
    if (move === "ㅎ") [keep, move] = ["", keep || "ㄷ"];
    let final = keep ? (syllable[2] === "ㄺ" ? "ㄱ" : syllable[2] === "ㄻ" ? "ㅁ" : stop(keep)) : stop(move);
    if ("ㄱㄷㅂ".includes(final) && final) {
      if ("ㄴㅁ".includes(next[0])) final = { ㄱ: "ㅇ", ㄷ: "ㄴ", ㅂ: "ㅁ" }[final]!;
      else if (TENSE[next[0]]) next[0] = TENSE[next[0]];
    }
    if ((final === "ㄴ" && next[0] === "ㄹ") || (final === "ㄹ" && next[0] === "ㄴ")) final = next[0] = "ㄹ";
    syllable[2] = final;
  });
  return all.map(([a, b, c]) => a + (SAME_VOWEL[b] ?? b) + c).join("");
}

const KOREAN_PARTICLES = ("에서는 에게서 한테서 으로는 에서도 까지는 부터는 이라도 이라는 에서 에게 한테 께서 으로 이랑 하고 부터 까지 보다 처럼 마다 밖에 조차 마저 이나 라도 에는 에도 와는 과는 만은 로는 " +
  "은 는 이 가 을 를 에 의 도 만 로 와 과 랑 께 나 들").split(" ");
// These forms depend on whether the word before ends in a consonant. 먹는 is a verb: after ㄱ the particle is 은.
const AFTER_CONSONANT = list("은 이 을 과 으로 이랑 이나 이라도 이라는");
const AFTER_VOWEL = list("는 가 를 와 랑 나 라도");
const KOREAN_ENDING = /(?:다|요|까|죠|지|고|서|면|며|니|데|던|게|려|러|자|네|군|구나|어|아|야|해|는|은|을|기|음|듯|든|라|라고|지만|니까|도록|거든|는지|습니다|입니다|[가-힣]?[했겠였었았갔왔봤됐])$/u;

const ends = (text: string, particle: string) => {
  const stem = text.slice(0, -particle.length);
  if (!stem || !text.endsWith(particle)) return null;
  const closed = !!syllables(stem).at(-1)?.[2];
  return (AFTER_CONSONANT.has(particle) && !closed) || (AFTER_VOWEL.has(particle) && closed) ? null : stem;
};

export function koreanCause(word: string, typed: string): DifferenceCause {
  if (!typed) return "word";
  // A particle was left out, added or changed on the same word
  for (const particle of KOREAN_PARTICLES) {
    const stem = ends(word, particle);
    if (stem && (typed === stem || KOREAN_PARTICLES.some((other) => typed === stem + other))) return "weak";
  }
  if (koreanSound(word) === koreanSound(typed)) return "spelling";
  if (KOREAN_PARTICLES.some((other) => typed === word + other)) return "weak";
  const [a, b] = [jamo(word), jamo(typed)];
  let shared = 0;
  while (shared < a.length && a[shared] === b[shared]) shared++;
  const first = syllables(word)[0];
  // 하다 changes its vowel: 합니다, 했습니다
  const hada = /^[하해했합한할함]/.test(word) && /^[하해했합한할함]/.test(typed);
  if ((shared >= 2 || hada) && first && KOREAN_ENDING.test(word) && KOREAN_ENDING.test(typed) && [...word].length >= 2 &&
    (hada || shared >= Math.min(a.length, b.length) / 3)) return "ending";
  return overlap(a, b) >= 0.6 ? "sound" : "word";
}

function koreanDifferences(grade: Grade, gaps: Set<number>, other: (word: string, typed: string) => DifferenceCause): WordDifference[] {
  const text = (tokens: Grade["transcriptResult"], indexes: number[], joiner: string) => indexes.map((i) => tokens[i].word.normalize("NFKC")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean).join(joiner);
  // Scored by syllable, so one difference can run over several words. They are compared one by one.
  const edits = grade.edits.flatMap(({ expected, actual }) => expected.length > 1 && expected.length === actual.length
    ? expected.map((index, n) => ({ expected: [index], actual: [actual[n]] })) : [{ expected, actual }]);
  return edits.flatMap(({ expected, actual }): WordDifference[] => {
    if (!expected.length || expected.every((i) => gaps.has(i))) return [];
    const word = text(grade.transcriptResult, expected, " ");
    const typed = text(grade.originalInputResult, actual, " ");
    if (!word || word === typed) return [];
    const bare = (value: string) => value.replace(/[^\p{Script=Hangul}]/gu, "");
    const cause = /^[A-Za-z' -]+$/.test(word) ? other(word, typed) : koreanCause(bare(word) || word, bare(typed));
    return [{ word, ...(typed && { typed }), cause, tokens: expected }];
  });
}

/** The differences word by word, or null where the language has no such rules. `other` sorts words in Latin letters. */
export function eastAsianDifferences(
  grade: Grade, language: string | undefined, gaps: Set<number>, other: (word: string, typed: string) => DifferenceCause,
): WordDifference[] | null {
  if (language === "zh") return null;
  const text = grade.transcriptResult.map(({ word }) => word).join("");
  if (/\p{Script=Hangul}/u.test(text)) return koreanDifferences(grade, gaps, other);
  if (language === "ja" ? /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) {
    return japaneseDifferences(grade, gaps, other);
  }
  return null;
}
