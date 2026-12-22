import assert from "node:assert/strict";
import { test } from "node:test";
import { abilityGroups, nearestObservation, percent, reportLanguages, reportProgress, trendWindow } from "./reportMetrics.ts";
import type { ListeningOverview, StageMeta } from "./listeningTypes.ts";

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
