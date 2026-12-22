import { test } from "node:test";
import assert from "node:assert/strict";
import { jointCandidates, jointFocus } from "./jointPractice.ts";

test("joint practice excludes all exposed sentences and invalid clips, and caps each batch at five", () => {
  const items = Array.from({ length: 13 }, (_, i) => ({
    transcript: i === 4 ? "♪" : "こんにちは", start: i, end: i === 5 ? i : i + 1, userInput: i === 2 ? "a" : "",
  }));
  const session = { total: items.length, transcriptVersion: "v1", answers: [{ index: 3 }], seen: [1] };
  assert.deepEqual(jointCandidates(items, "v1", [0], session), [6, 7, 8, 9, 10]);
  assert.deepEqual(jointCandidates(items, "v2", [0], session), []);
  assert.deepEqual(jointCandidates(items, "v1", [0], { ...session, total: 12 }), []);
  assert.deepEqual(jointCandidates(items, "v1", [0], { ...session, seen: [1, 6, 7, 8, 9, 10] }), [11, 12]);
});

test("joint practice separates the two dimensions on both sides of the threshold", () => {
  assert.equal(jointFocus(80, 80), "jointBothStrong");
  assert.equal(jointFocus(80, 79), "jointMeaningFocus");
  assert.equal(jointFocus(79, 80), "jointWordingFocus");
  assert.equal(jointFocus(0, 0), "jointBothFocus");
});
