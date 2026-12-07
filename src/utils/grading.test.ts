import { test } from "node:test";
import assert from "node:assert/strict";
import { dictationProgress, gradeAnswer, isNear, missedWords } from "./grading.ts";

const statuses = (tokens: { status: string }[]) => tokens.map((t) => t.status);

test("an exact answer scores 100 whatever the case and punctuation", () => {
  const grade = gradeAnswer("the cat sat on the mat", "The cat sat on the mat.");
  assert.equal(grade.completionPercentage, 100);
  assert.ok(grade.transcriptResult.every((t) => t.isCorrect));
});

test("contractions, numbers, hyphens and accents are equivalent", () => {
  assert.equal(gradeAnswer("i cannot believe it is twenty one degrees", "I can't believe it's 21 degrees!").completionPercentage, 100);
  assert.equal(gradeAnswer("a well known cafe", "a well-known café").completionPercentage, 100);
  assert.equal(gradeAnswer("the 3rd time", "the third time").completionPercentage, 100);
});

test("a close misspelling is near and earns half credit", () => {
  const grade = gradeAnswer("he wore pajama", "He wore pajamas");
  assert.deepEqual(statuses(grade.transcriptResult), ["correct", "correct", "near"]);
  assert.deepEqual(statuses(grade.originalInputResult), ["correct", "correct", "near"]);
  assert.equal(grade.completionPercentage, (2.5 / 3) * 100);
});

test("words are matched in order", () => {
  const grade = gradeAnswer("the cat and the dog", "the dog and the cat");
  assert.deepEqual(statuses(grade.transcriptResult), ["correct", "missing", "correct", "correct", "missing"]);
  assert.deepEqual(statuses(grade.originalInputResult), ["correct", "extra", "correct", "correct", "extra"]);
});

test("extra and repeated words are marked extra without losing credit", () => {
  const grade = gradeAnswer("hello hello world", "Hello world");
  assert.equal(grade.completionPercentage, 100);
  assert.deepEqual(statuses(grade.originalInputResult), ["extra", "correct", "correct"]);
});

test("an empty answer misses everything", () => {
  const grade = gradeAnswer("", "Hello world");
  assert.equal(grade.completionPercentage, 0);
  assert.deepEqual(statuses(grade.transcriptResult), ["missing", "missing"]);
});

test("Chinese and Japanese are graded per character; punctuation is free", () => {
  const zh = gradeAnswer("你好世姐", "你好，世界！");
  assert.deepEqual(statuses(zh.transcriptResult), ["correct", "correct", "correct", "correct", "missing", "correct"]);
  assert.equal(zh.completionPercentage, 75);
  assert.equal(gradeAnswer("日本語を勉強します", "日本語を勉強します。").completionPercentage, 100);
  assert.equal(gradeAnswer("", "你好").completionPercentage, 0);
});

test("Korean keeps its spaced words for display", () => {
  const grade = gradeAnswer("한국어 공무", "한국어 공부");
  assert.deepEqual(grade.transcriptResult.map((t) => t.word), ["한국어", "공부"]);
  assert.deepEqual(statuses(grade.transcriptResult), ["correct", "near"]);
});

test("near needs real similarity", () => {
  assert.ok(isNear("pajama", "pajamas"));
  assert.ok(isNear("car", "cars"));
  assert.ok(!isNear("cat", "dog"));
  assert.ok(!isNear("a", "an"));
  assert.ok(!isNear("界", "姐"));
});

test("missed words are the wrong transcript words without punctuation", () => {
  assert.deepEqual(missedWords(gradeAnswer("the cat", "The cat's mat!")), ["cat's", "mat"]);
});

test("dictation progress weighs sentences by their units in every language", () => {
  // Chinese has no spaces: the long sentence must not count as one word
  const zh = dictationProgress([
    { transcript: "我们今天去公园散步", userInput: "我们今天去公园散步" },
    { transcript: "好", userInput: "" },
  ]);
  assert.equal(zh.completion, 90);
  assert.equal(zh.accuracy, 100);

  const en = dictationProgress([
    { transcript: "He wore pajamas", userInput: "he wore pajama" },
    { transcript: "The end.", userInput: "the end" },
  ]);
  assert.equal(en.completion, 100);
  // (2.5 + 2) / 5
  assert.equal(en.accuracy, 90);
});

test("dictation progress reaches 100 only when every sentence is answered", () => {
  const sentences = Array.from({ length: 300 }, (_, i) => ({ transcript: "one two", userInput: i ? "one two" : "" }));
  assert.equal(dictationProgress(sentences).completion, 99);
  // Punctuation-only lines still count
  assert.equal(dictationProgress([{ transcript: "Hello", userInput: "hello" }, { transcript: "♪♪", userInput: "" }]).completion, 50);
  assert.deepEqual(dictationProgress([]), { completion: 0, accuracy: 0 });
});
