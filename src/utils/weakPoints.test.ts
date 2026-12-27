import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeDictation, diagnoseSentence, sentenceSkills } from "./weakPoints.ts";

const sentence = (transcript: string, userInput: string, seconds = 10) => ({ transcript, userInput, start: 0, end: seconds });

const counts = (result: ReturnType<typeof analyzeDictation>) =>
  Object.fromEntries(result.weakPoints.map((w) => [w.key, w.count]));

test("wrong words are sorted into weak points with examples", () => {
  const result = analyzeDictation([
    sentence("They walked to the store yesterday.", "They walk store yesterday."),
    sentence("It's twenty degrees outside.", "Is degrees outside."),
    sentence("The photosynthesis experiment worked.", "The photosynthesis experimant worked."),
  ]);
  assert.equal(result.answered, 3);
  const tally = counts(result);
  assert.equal(tally.wordEndings, 1);
  assert.equal(tally.functionWords, 2);
  assert.equal(tally.contractions, 1);
  assert.equal(tally.numbers, 1);
  assert.equal(tally.nearMisses, 1);
  assert.deepEqual(result.weakPoints.find((w) => w.key === "functionWords")!.examples, ["to", "the"]);
  // Most frequent first
  assert.equal(result.weakPoints[0].key, "functionWords");
});

test("wrong sentences come lowest score first; perfect and blank ones are left out", () => {
  const result = analyzeDictation([
    sentence("Hello there my friend.", "Hello there my friend."),
    sentence("This one is mostly right.", "This one is right."),
    sentence("Completely different words here.", "nothing"),
    { transcript: "Not answered.", start: 0, end: 1 },
  ]);
  assert.equal(result.answered, 3);
  assert.deepEqual(result.wrong.map((w) => w.index), [2, 1]);
  assert.ok(result.wrong[0].score < result.wrong[1].score);
  assert.ok(result.accuracy > 0 && result.accuracy < 100);
});

test("fast sentences count when the answer falls short", () => {
  const fast = "We need to get going right now before it gets dark outside";
  const result = analyzeDictation([sentence(fast, "We need to go", 2), sentence(fast, fast, 2)]);
  assert.equal(counts(result).fastSentences, 1);
});

test("long missed words and Chinese near misses", () => {
  assert.equal(counts(analyzeDictation([sentence("An extraordinary day.", "An day.")])).longWords, 1);
  const chinese = analyzeDictation([sentence("我们今天去公园", "我们今天去")]);
  assert.equal(chinese.wrong.length, 1);
  assert.deepEqual(chinese.weakPoints, []);
});

test("nothing answered", () => {
  assert.deepEqual(analyzeDictation([]), {
    answered: 0, accuracy: 0, skills: {}, weakPoints: [], leftOut: 0, writtenWrong: 0, wrong: [],
    unfinished: 0, finishedAccuracy: null, causes: [],
  });
});

test("one sentence's diagnosis lists its wrong words in order, left out or written wrong", () => {
  const diagnosis = diagnoseSentence(sentence("They walked to the store yesterday.", "They walk store yesterday."))!;
  assert.equal(diagnosis.score < 100, true);
  assert.deepEqual(diagnosis.words, [
    { word: "walked", key: "wordEndings", kind: "near", impact: false, missed: false, typed: "walk" },
    { word: "to", key: "functionWords", kind: "missing", impact: false, missed: true, typed: undefined },
    { word: "the", key: "functionWords", kind: "missing", impact: false, missed: true, typed: undefined },
  ]);
  assert.equal(diagnosis.fast, false);
});

test("a sentence's diagnosis agrees with the whole-video analysis", () => {
  const attempts = [
    sentence("It's twenty degrees outside.", "Is degrees outside."),
    sentence("The photosynthesis experiment worked.", "The photosynthesis experimant worked."),
    sentence("We went to the market and bought some fresh bread.", "We bread.", 2),
  ];
  const whole = counts(analyzeDictation(attempts));
  const summed: Record<string, number> = {};
  attempts.forEach((a) => {
    const diagnosis = diagnoseSentence(a)!;
    // Words inside a stretch left out are shown on the sentence, not counted one by one
    diagnosis.words.filter((w) => !w.gap).forEach((w) => w.key && (summed[w.key] = (summed[w.key] ?? 0) + 1));
    if (diagnosis.fast) summed.fastSentences = (summed.fastSentences ?? 0) + 1;
  });
  assert.deepEqual(summed, whole);
});

test("a perfect sentence has nothing to diagnose; a blank one isn't diagnosed", () => {
  assert.deepEqual(diagnoseSentence(sentence("Hello there.", "hello there")), { score: 100, words: [], fast: false });
  assert.equal(diagnoseSentence(sentence("Hello there.", "  ")), null);
});

test("the attempt counts words left out apart from words written wrong", () => {
  const result = analyzeDictation([sentence("They walked to the store yesterday.", "They walk store yesterday.")]);
  // "to" and "the" left out, "walked" written as "walk"
  assert.equal(result.leftOut, 2);
  assert.equal(result.writtenWrong, 1);
  const functionWords = result.weakPoints.find((w) => w.key === "functionWords")!;
  assert.equal(functionWords.count, 2);
  assert.equal(functionWords.missed, 2);
  assert.equal(result.weakPoints.find((w) => w.key === "wordEndings")!.missed, 0);
});

test("describe the observed contrast and mark possible meaning changes independently of spelling", () => {
  for (const [transcript, answer, key] of [
    ["She paid fifteen dollars.", "She paid fifty dollars.", "numbers"],
    ["She paid $15.", "She paid $50.", "numbers"],
    ["I can go.", "I can't go.", "negation"],
    ["I can't go.", "I can go.", "negation"],
    ["They accepted the offer.", "They rejected the offer.", "direction"],
    ["Prices increased.", "Prices decreased.", "direction"],
    ["We'll meet on Monday.", "We'll meet on Friday.", "time"],
    ["He might go.", "He must go.", "degree"],
    ["She told me.", "He told me.", "relations"],
    ["He saw Mary.", "He saw Susan.", "entities"],
    ["It happened before dinner.", "It happened after dinner.", "relations"],
    ["私は昨日学校に行きました。", "私は今日学校に行きました。", "time"],
    ["我不会去。", "我会去。", "negation"],
    ["저는 안 가요.", "저는 가요.", "negation"],
  ]) {
    const attempt = sentence(transcript, answer);
    const diagnosis = diagnoseSentence(attempt)!;
    assert.ok(diagnosis.words.some((w) => w.key === key && w.impact), transcript);
    const result = analyzeDictation([attempt]);
    assert.deepEqual(result.skills[key], { total: 1, errors: 1 }, transcript);
    assert.equal(result.wrong[0].impact, true);
    assert.ok(result.wrong[0].keys.some((k) => k === key));
  }
  const money = sentence("She paid fifteen dollars.", "She paid fifty dollars.");
  assert.deepEqual(diagnoseSentence(money)?.words, [
    { word: "fifteen", typed: "fifty", kind: "replacement", key: "numbers", missed: false, impact: true },
  ]);
  assert.equal(analyzeDictation([money]).leftOut, 0);
  assert.equal(analyzeDictation([money]).writtenWrong, 1);
});

test("extra, missing, near and replaced items remain aligned after compound tokens", () => {
  const added = diagnoseSentence(sentence("We need to go.", "We need not to go."))!;
  assert.deepEqual(added.words, [
    { word: "not", typed: "not", kind: "extra", key: "negation", missed: false, impact: true },
  ]);
  const contrast = diagnoseSentence(sentence("I can't open the locked door.", "I can open looked door."))!;
  assert.deepEqual(contrast.words.map((w) => [w.word, w.kind, w.typed]), [
    ["can't", "replacement", "can"], ["the", "missing", undefined], ["locked", "near", "looked"],
  ]);
});

test("skill counts include fully correct opportunities and count each answered sentence once", () => {
  const a = sentence("I saw two cats and three birds.", "I saw four cats and five birds.");
  const b = sentence("I paid 15 dollars.", "I paid fifteen dollars.");
  const c = sentence("He bought 10 books.", "");
  const d = sentence("She had left.", "She'd left.");
  const result = analyzeDictation([a, b, c, d]);
  assert.deepEqual(result.skills.numbers, { total: 2, errors: 1 });
  assert.equal(result.answered, 3);
  assert.equal(result.wrong.length, 1);
  assert.equal(result.weakPoints.find((w) => w.key === "numbers")?.count, 2);
  assert.ok(sentenceSkills(c).keys.includes("numbers"));
  assert.deepEqual(sentenceSkills(c).errors, []);
  assert.equal(sentenceSkills(c).impact, false);
  assert.deepEqual(result.wrong[0].keys, sentenceSkills(a).errors);
});

test("the review of one video tells unfinished sentences from single mistakes, as the reports do", () => {
  const result = analyzeDictation([
    sentence("As a BBC war correspondent, Fergal witnessed some of the most violent events in recent history.", "As a BBC."),
    sentence("She walked to the station.", "she walked the station"),
    sentence("It is late.", "it is late"),
  ]);
  assert.equal(result.unfinished, 1);
  assert.equal(result.leftOut, 1);
  assert.deepEqual(result.weakPoints.map(({ key, count }) => [key, count]), [["functionWords", 1]]);
  // BBC was written; Fergal, inside the gap, was never tried
  assert.deepEqual(result.skills.entities, { total: 1, errors: 0 });
  assert.ok(result.finishedAccuracy! > result.accuracy);
  assert.deepEqual(result.causes, [{ key: "gap", indexes: [0] }, { key: "weak", indexes: [1] }]);
});
