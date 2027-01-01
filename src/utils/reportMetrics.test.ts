import assert from "node:assert/strict";
import { test } from "node:test";
import { goalText, reportGoal,
  abilityGroups, comparablePairs, completedPlan, evidenceExcerpt, nearestObservation, percent, pointBreakdown,
  reportLanguages, reportMode, reportProgress, skillKey, trendWindow,
} from "./reportMetrics.ts";
import { reportI18n } from "./reportI18n.ts";
import type { JointStats, ListeningOverview, StageContent, StageMeta, StageReport } from "./listeningTypes.ts";

const stage = (language: string, id: number): StageMeta => ({
  id, language, milestone: 5, trial: false, unread: true, explanationLanguage: "zh",
  createdAt: `2026-12-${id}T19:00:00Z`,
});
const overview: ListeningOverview = {
  full: true, trialUsed: false, interval: 5, minSentences: 50, minPerVideo: 5, pending: [], failed: [],
  history: [stage("ja", 10), stage("en", 11)],
  languages: [
    { language: "ja", videos: 7, sentences: 68, next: 10, accuracy: 76, minutes: 25 },
    { language: "zh", videos: 5, sentences: 45, next: 5, accuracy: 68, minutes: null },
  ],
};

test("the newest saved stage chooses the default language without counting its translation", () => {
  assert.deepEqual(reportLanguages(overview), ["en", "ja", "zh"]);
  assert.deepEqual(reportLanguages({ ...overview, history: [], pending: ["ko"] }), ["ko", "ja", "zh"]);
});

test("five videos alone do not unlock the initial report and the counter advances per language", () => {
  const first = reportProgress(overview, "zh");
  assert.equal(first.filled, 5);
  assert.equal(first.sentencesLeft, 5);
  assert.equal(first.left, 0);
  const again = reportProgress(overview, "ja");
  assert.equal(again.first, false);
  assert.equal(again.filled, 2);
  assert.equal(again.left, 3);
  assert.equal(again.sentencesLeft, 0);
  assert.equal(again.total, 5);
  assert.equal(again.videos, 7);
  // Six videos in the first report, none since: nothing new yet, five to go
  const fresh = reportProgress({ ...overview, languages: [{ ...overview.languages[0], videos: 6, next: 11 }] }, "ja");
  assert.deepEqual([fresh.filled, fresh.total, fresh.left, fresh.videos], [0, 5, 5, 6]);
  // A free account whose videos are in two languages needs fewer for its first report
  const few = reportProgress({ ...overview, history: [], languages: [{ ...overview.languages[1], videos: 2, next: 3 }] }, "zh");
  assert.deepEqual([few.filled, few.total, few.left], [2, 3, 1]);
});

test("trend windows preserve UTC gaps and recorded zeroes, never zero-fill missing dates", () => {
  const entries = ["2026-12-02", "2026-12-01", "2026-11-26", "2026-12-03", "2026-11-25"].map((date, i) => ({
    date, accuracy: i === 1 ? null : i * 10, review: null, sentences: 2, semantic: null,
  }));
  const { rows, dateAt } = trendWindow(entries, 7, "2026-12-02T23:59:59Z");
  assert.equal(dateAt(0), "2026-11-26");
  assert.deepEqual(rows.map((p) => p.offset), [0, 6]);
  assert.equal(nearestObservation(rows, 5)?.accuracy, 0);
  assert.equal(nearestObservation([], 6), undefined);
  assert.deepEqual([percent(0), percent(null)], ["0%", "–"]);
});

test("radar uses a stable category order and keeps missing scores separate from zero", () => {
  const axes = ["time", "numbers", "nearMisses", "main_idea"].map((key, i) => ({
    key, videos: 2, total: 12, errors: 0, score: i === 0 ? null : 0,
  }));
  const groups = abilityGroups(axes);
  assert.deepEqual(groups.map((g) => g.key), ["details", "form", "semantic"]);
  assert.deepEqual(groups[0].axes.map((a) => a.score), [0, null]);
});

test("views share the archived report while retaining only their own completed days", () => {
  const content = { mode: "semantic", views: { words: {}, semantic: {}, combined: {} } } as StageContent;
  assert.equal(reportMode(content).mode, "semantic");
  assert.equal(reportMode(content, "words").mode, "words");
  assert.equal(reportMode({} as StageContent, "words").mode, undefined);
  const report = { content, completedDays: [2], completedDaysByView: { words: [1, 3] } } as StageReport;
  assert.deepEqual(completedPlan(report, "semantic"), [2]);
  assert.deepEqual(completedPlan(report, "words"), [1, 3]);
  assert.deepEqual(completedPlan(report, "combined"), []);
  assert.deepEqual(completedPlan(report), [2]);
});

test("only verified pairs with both scores can support comparison", () => {
  const joint = { count: 5, wordScore: 0, semanticScore: 75 } as JointStats;
  assert.equal(comparablePairs(joint), true);
  assert.equal(comparablePairs({ ...joint, count: 4 }), false);
  assert.equal(comparablePairs({ ...joint, semanticScore: null }), false);
  assert.equal(comparablePairs(undefined), false);
});

test("meaning-point counts and semantic evidence distinguish missing observations from genuine zeros", () => {
  const empty = { covered: 0, partial: 0, missed: 0, wrong: 0 };
  assert.deepEqual(pointBreakdown(empty).map((row) => row.share), [null, null, null, null]);
  assert.deepEqual(pointBreakdown({ ...empty, covered: 3, wrong: 1 }).map((row) => row.share), [75, 0, 0, 25]);
  assert.equal(evidenceExcerpt("They can’t go.", "can't").cue, "can't");
  assert.equal(evidenceExcerpt("They left.", "invented words").cue, undefined);
  assert.equal(skillKey("cause", "semantic"), "reportTag_cause");
  assert.equal(skillKey("main_idea"), "semanticDimension_main_idea");
});

test("mode-specific charts isolate semantic reviews and overlapping skill labels", () => {
  const row = { date: "2026-12-03", accuracy: null, sentences: 0, semantic: null, review: null, semanticReview: 0 };
  assert.equal(trendWindow([row], 7, row.date, "semantic").rows.length, 1);
  assert.equal(trendWindow([row], 7, row.date, "words").rows.length, 0);
  const axis = { key: "numbers", videos: 3, total: 11, errors: 3, score: 75 };
  assert.equal(abilityGroups([{ ...axis, mode: "words" }, { ...axis, mode: "semantic", score: 20 }])[0].axes[0].score, 75);
});

test("all five report languages expose the same labels and interpolation variables", () => {
  const labels = Object.entries(reportI18n);
  assert.deepEqual(labels.map(([key]) => key), ["en", "zh", "zhTraditional", "ja", "ko"]);
  const fields = (text: string) => [...text.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort();
  for (const [lang, translations] of labels) {
    for (const [key, english] of Object.entries(reportI18n.en)) {
      const message = translations[key];
      assert.ok(message?.trim(), lang + "." + key);
      assert.deepEqual(fields(message), fields(english), lang + "." + key);
    }
    for (const name of ["cause", "condition", "contrast", "roles", "other"]) {
      assert.ok(translations[skillKey(name, "semantic")]);
    }
  }
});

test("the next report counts this video as soon as enough of it is answered", () => {
  const counter = { language: "en", videos: 3, next: 5, first: true, complete: 30, minSentences: 50, minPerVideo: 5, here: 2, locked: false };
  assert.deepEqual(reportGoal(counter, 3), { first: true, total: 5, left: 2, done: 3, here: 2, sentences: 0 });
  assert.deepEqual(reportGoal(counter, 5), { first: true, total: 5, left: 1, done: 4, here: 0, sentences: 0 });
  assert.deepEqual(reportGoal({ ...counter, here: 6 }, 6), { first: true, total: 5, left: 2, done: 3, here: 0, sentences: 0 });
  assert.deepEqual(reportGoal({ ...counter, videos: 5, here: 6 }, 6), { first: true, total: 5, left: 0, done: 5, here: 0, sentences: 20 });
  assert.deepEqual(reportGoal({ ...counter, videos: 5, here: 6, complete: 50 }, 6), { first: true, total: 5, left: 0, done: 5, here: 0, sentences: 0 });
  // Later reports: five videos each, however many came before
  assert.deepEqual(reportGoal({ ...counter, videos: 12, next: 15, first: false, here: 6 }, 6), { first: false, total: 5, left: 3, done: 2, here: 0, sentences: 0 });
  assert.equal(reportGoal({ ...counter, locked: true }, 6), null);
});

test("what is left is said in videos, then sentences, and a later report is called the next one", () => {
  const counter = { language: "en", videos: 1, next: 5, first: true, complete: 30, minSentences: 50, minPerVideo: 5, here: 6, locked: false };
  const said = (change: object) => goalText(reportGoal({ ...counter, ...change }, 6)!);
  assert.deepEqual(said({}), ["reportGoalVideos", { count: 4 }]);
  assert.deepEqual(said({ videos: 5 }), ["reportGoalSentences", { count: 20 }]);
  assert.equal(said({ videos: 5, complete: 50 })[0], "reportGoalReady");
  assert.deepEqual(said({ videos: 5, next: 10, first: false }), ["reportGoalNext", { count: 5 }]);
});
