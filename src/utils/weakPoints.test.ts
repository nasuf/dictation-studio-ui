import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeDictation, diagnoseSentence } from "./weakPoints.ts";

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
    answered: 0, accuracy: 0, weakPoints: [], leftOut: 0, writtenWrong: 0, wrong: [],
  });
});

test("one sentence's diagnosis lists its wrong words in order, left out or written wrong", () => {
  const diagnosis = diagnoseSentence(sentence("They walked to the store yesterday.", "They walk store yesterday."))!;
  assert.equal(diagnosis.score < 100, true);
  assert.deepEqual(diagnosis.words, [
    { word: "walked", key: "wordEndings", missed: false, typed: "walk" },
    { word: "to", key: "functionWords", missed: true, typed: undefined },
    { word: "the", key: "functionWords", missed: true, typed: undefined },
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
    diagnosis.words.forEach((w) => w.key && (summed[w.key] = (summed[w.key] ?? 0) + 1));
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
