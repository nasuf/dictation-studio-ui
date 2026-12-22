import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_PACK_FEATURES, AI_TRIAL_FEATURES, FREE_PLAN_CARD, PRODUCT_CARDS } from "./const.ts";
import { packI18n } from "./packI18n.ts";
import { firstAttemptDifference, packLimits, practiceSkills, type ListeningStats } from "./pack.ts";

const stats = (overrides: Partial<ListeningStats>): ListeningStats => ({
  sentences: 12, videos: 3, accuracy: 75, skills: {},
  semantic: { count: 0, main_idea: null, details: null, accuracy: null },
  ...overrides,
});

test("all AI offers carry identical features and no add-on resells existing dictation rights", () => {
  assert.equal(AI_PACK_FEATURES.length, AI_TRIAL_FEATURES.length);
  assert.ok(AI_PACK_FEATURES.includes("planSemanticFull"));
  assert.ok(AI_PACK_FEATURES.includes("planReviewFull"));
  assert.equal(AI_PACK_FEATURES.indexOf("planReviewFull"), AI_TRIAL_FEATURES.indexOf("planReviewTrial"));
  assert.ok(AI_PACK_FEATURES.includes("planCombinedFull"));
  assert.ok(AI_PACK_FEATURES.includes("planProfileFull"));
  assert.equal(AI_PACK_FEATURES.indexOf("planStageFull"), 0);
  assert.equal(AI_TRIAL_FEATURES.indexOf("planStageTrial"), 0);
  assert.deepEqual(FREE_PLAN_CARD.features.slice(2).map((row) => row.feature), AI_TRIAL_FEATURES);
  for (const [id, card] of Object.entries(PRODUCT_CARDS)) {
    assert.deepEqual(card.features.filter((key) => AI_PACK_FEATURES.includes(key)), AI_PACK_FEATURES);
    if (id.startsWith("AI:")) assert.ok(card.features.every((key) => AI_PACK_FEATURES.includes(key) || key === "planNoRenewal"));
  }
});

test("all five locales provide the same card keys and interpolation fields", () => {
  const fields = (text: string) => Array.from(text.matchAll(/{{(\w+)}}/g), (m) => m[1]).sort();
  assert.deepEqual(Object.keys(packI18n).sort(), ["en", "ja", "ko", "zh", "zhTraditional"]);
  for (const dictionary of Object.values(packI18n)) {
    assert.match(dictionary.planStageFull, /5/);
    assert.match(dictionary.planStageTrial, /1/);
    assert.match(dictionary.packReportRules, /50/);
    assert.match(dictionary.packEarlyReview, /20/);
    assert.match(dictionary.packReviewRules, /{{reviewPerSentence}}/);
    assert.notEqual(dictionary.reportsUnread, dictionary.listeningReports);
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(packI18n.en).sort());
    for (const [key, value] of Object.entries(dictionary)) {
      assert.ok(value.trim().length > 0);
      assert.deepEqual(fields(value), fields(packI18n.en[key as keyof typeof packI18n.en]), key);
    }
    for (const key of [...AI_PACK_FEATURES, ...AI_TRIAL_FEATURES]) {
      const label = dictionary[key as keyof typeof dictionary];
      assert.ok(label, key);
      for (const field of fields(label)) assert.ok(field in packLimits(), field);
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
