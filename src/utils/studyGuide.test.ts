import { test } from "node:test";
import assert from "node:assert/strict";
import { ownEntries, containsTerm, guideProgress, guideTime, collectVocabulary } from "./studyGuide.ts";
import { guideI18n } from "./guideI18n.ts";
import type { VideoOverview } from "./type";

const sentences = [
  { transcript: "We can figure out why.", answered: true, missed: ["figure"] },
  { transcript: "今日はいい天気ですね。", answered: true, missed: [] },
  { transcript: "The answer is secret.", answered: false, missed: ["secret"] },
];
const overview: VideoOverview = {
  summary: "summary",
  sentenceCount: 3,
  checks: sentences.map(({ transcript }, index) => ({ index, example: transcript, focus: "main" })),
  key_vocabulary: [
    { word: "figure out", meaning: "弄清", index: 0 },
    { word: "天気", meaning: "天气", index: 1 },
    { word: "secret", meaning: "秘密", index: 2 },
  ],
};

test("practice and vocabulary only reveal answered lines by default", () => {
  assert.deepEqual(guideProgress(overview, []).terms, []);
  const progress = guideProgress(overview, [-1, 0, 0, 1, 4]);
  assert.equal(progress.complete, false);
  assert.deepEqual(progress.checks.map((c) => c.index), [0, 1]);
  assert.deepEqual(progress.terms.map((v) => v.word), ["figure out", "天気"]);
  assert.ok(guideProgress(overview, [1, 2, 0]).complete);
  const entries = collectVocabulary({ insights: { status: "ready", overview }, sentences });
  assert.deepEqual(entries.filter((v) => v.key).map((v) => v.word), ["figure out", "天気"]);
  assert.equal(entries[0].missed, true);
  assert.ok(entries.every((v) => v.sentence !== 2));
});

test("preserve original senses and occurrence when an English word repeats", () => {
  const lines = ["This is the river bank.", "The bank is open."].map((transcript) => ({
    transcript, answered: true, missed: ["bank"],
  }));
  const entries = collectVocabulary({
    insights: {
      status: "ready",
      overview: { summary: "summary", key_vocabulary: [{ word: "bank", meaning: "银行", example: lines[1].transcript }] },
      sentences: ["河岸", "银行"].map((meaning) => ({ translation: "", note: "", words: [{ word: "bank", meaning }] })),
    },
    sentences: lines,
  });
  assert.deepEqual(entries.map((item) => [item.sentence, item.meaning, item.key]), [[1, "银行", true], [0, "河岸", false]]);
  assert.notEqual(entries[0].id, entries[1].id);
});

test("whole English words, unspaced Japanese and replay labels", () => {
  assert.ok(containsTerm("I can’t wait.", "can't"));
  assert.ok(containsTerm("To figure  out why", "figure out"));
  assert.ok(containsTerm("いい天気ですね。", "天気"));
  assert.equal(containsTerm("yesterday", "day"), false);
  assert.equal(guideTime(128.4), "2:08");
  assert.equal(guideTime(-1), "");
});

test("all interface translations have matching nonempty labels and interpolations", () => {
  for (const texts of Object.values(guideI18n)) {
    for (const key of Object.keys(guideI18n.en) as (keyof typeof guideI18n.en)[]) {
      assert.ok(texts[key].trim(), key);
      assert.deepEqual(texts[key].match(/{{\w+}}/g), guideI18n.en[key].match(/{{\w+}}/g));
    }
  }
});


test("unexplained words cannot inherit methods or prototypes from a JSON object", () => {
  const empty = ownEntries<Record<string, string>>({});
  assert.equal(empty["constructor"], undefined);
  assert.equal(empty["__proto__"], undefined);
  const existing = ownEntries(JSON.parse('{"constructor":{"meaning":"a builder"}}'));
  assert.deepEqual(existing["constructor"], { meaning: "a builder" });
});
