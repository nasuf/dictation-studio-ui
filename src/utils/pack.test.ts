import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAN_COMPARISON, PLAN_TITLES } from "./const.ts";
import { packI18n } from "./packI18n.ts";
import { plansI18n } from "./plansI18n.ts";
import { firstAttemptDifference, packLimits, practiceSkills, type ListeningStats } from "./pack.ts";

const stats = (overrides: Partial<ListeningStats>): ListeningStats => ({
  sentences: 12, videos: 3, accuracy: 75, skills: {},
  semantic: { count: 0, main_idea: null, details: null, accuracy: null },
  ...overrides,
});

test("the comparison and the plans on sale have a text in every language, with numbers from packLimits", () => {
  const fields = (text: string) => Array.from(text.matchAll(/{{(\w+)}}/g), (m) => m[1]).sort();
  assert.deepEqual(Object.keys(plansI18n).sort(), Object.keys(packI18n).sort());
  for (const [language, texts] of Object.entries(plansI18n) as [string, Record<string, string>][]) {
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(plansI18n.en).sort(), language);
    for (const [key, text] of Object.entries(texts)) {
      assert.ok(text.trim(), key);
      assert.deepEqual(fields(text), fields(plansI18n.en[key as keyof typeof plansI18n.en]), key);
    }
    for (const key of PLAN_COMPARISON.flat().filter(Boolean)) {
      assert.ok(texts[key], key);
      for (const field of fields(texts[key])) assert.ok(field in packLimits(), field);
    }
  }
  assert.deepEqual(Object.keys(PLAN_TITLES), ["Premium:30", "Premium:365", "Premium:36500", "AI:30", "AI:365", "AI:36500"]);
});

test("all five locales provide the same card keys and interpolation fields", () => {
  const fields = (text: string) => Array.from(text.matchAll(/{{(\w+)}}/g), (m) => m[1]).sort();
  assert.deepEqual(Object.keys(packI18n).sort(), ["en", "ja", "ko", "zh", "zhTraditional"]);
  for (const dictionary of Object.values(packI18n)) {
    assert.match(dictionary.packReportRules, /50/);
    assert.match(dictionary.packEarlyReview, /20/);
    assert.match(dictionary.packReviewRules, /{{reviewPerSentence}}/);
    assert.notEqual(dictionary.reportsUnread, dictionary.listeningReports);
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(packI18n.en).sort());
    for (const [key, value] of Object.entries(dictionary)) {
      assert.ok(value.trim().length > 0);
      assert.deepEqual(fields(value), fields(packI18n.en[key as keyof typeof packI18n.en]), key);
    }
  }
});

test("metered products have independent units and take limits from the access endpoint", () => {
  const old = packLimits();
  assert.equal(old.summaryTrial, 3);
  assert.equal(old.semanticTrial, 2);
  assert.equal(old.voiceFull, 1500);
  assert.deepEqual([old.reviewTrial, old.reviewFull, old.reviewPerSentence], [20, 100, 2]);
  assert.deepEqual(packLimits({
    source: "ai_pack", full: true, aiPackExpireTime: null,
    trial: { overviewVideos: 1, analyzedSentences: 7, glossaryWords: 4 },
    reportReview: { trial: 0, full: 36, perSentence: 1 },
    limits: { semantic_dictation: { trial: 0, full: 90 }, dictation_summary: { trial: 5, full: 80 } },
  }), { ...old, overview: 1, sentences: 7, glossary: 4, semanticTrial: 0, semanticFull: 90,
    summaryTrial: 5, summaryFull: 80, reviewTrial: 0, reviewFull: 36, reviewPerSentence: 1 });
});

test("profiles never compare periods with missing scores, few answers or only one video", () => {
  for (const sparse of [stats({ sentences: 9 }), stats({ videos: 1 }), stats({ accuracy: null })]) {
    assert.equal(firstAttemptDifference(sparse, stats({})), null);
    assert.equal(firstAttemptDifference(stats({}), sparse), null);
  }
  const mixed = stats({ videos: 4, semantic: { count: 15, main_idea: 82, details: 70, accuracy: 83 } });
  assert.equal(firstAttemptDifference(mixed, stats({})), null);
  assert.equal(firstAttemptDifference({ ...mixed, wordVideos: 1 }, stats({})), null);
  assert.equal(firstAttemptDifference({ ...mixed, wordVideos: 2 }, stats({})), 0);
  assert.equal(firstAttemptDifference(stats({ accuracy: 85 }), stats({})), 10);
  assert.equal(firstAttemptDifference(stats({ accuracy: 0 }), stats({})), -75);
  assert.equal(firstAttemptDifference(stats({}), stats({})), 0);
});

test("a single rare error does not outrank a recurring error in the practice selector", () => {
  const sample = stats({ skills: {
    direction: { errors: 1, total: 1 },
    negation: { errors: 0, total: 8 },
    numbers: { errors: 4, total: 18 },
  } });
  assert.deepEqual(practiceSkills(sample).map(([key]) => key), ["numbers", "direction"]);
});
