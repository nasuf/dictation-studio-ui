import { test } from "node:test";
import assert from "node:assert/strict";
import { canPair, jointFocus, newlyBlocked } from "./jointPractice.ts";

test("only a sentence whose original is still unknown can be retold and then written down", () => {
  const item = (userInput = "", transcript = "こんにちは") => ({ transcript, start: 0, end: 1, userInput });
  const session = { answers: [{ index: 3 }], blocked: [4] };
  assert.equal(canPair(0, item(), [], session), true);
  assert.equal(canPair(1, item(), [1], session), false);
  assert.equal(canPair(2, item("a"), [], session), false);
  assert.equal(canPair(3, item(), [], session), false);
  assert.equal(canPair(4, item(), [], session), false);
  assert.equal(canPair(5, item("", "♪"), [], session), false);
  assert.equal(canPair(0, item(), [], null), false);
  assert.equal(canPair(9, undefined, [], session), false);
});

test("a refused answer is told once, when it leaves the screen", () => {
  const shown = { total: 3, answers: [{ index: 0 }, { index: 1 }] };
  const refused = { total: 3, answers: [{ index: 0 }], blocked: [1] };
  assert.deepEqual(newlyBlocked(shown, refused), [1]);
  assert.deepEqual(newlyBlocked(refused, refused), []);
  assert.deepEqual(newlyBlocked(null, refused), []);
  assert.deepEqual(newlyBlocked(shown, null), []);
  // Sent again unchanged
  assert.deepEqual(newlyBlocked({ ...refused, answers: shown.answers }, refused), [1]);
});

test("joint practice separates the two dimensions on both sides of the threshold", () => {
  assert.equal(jointFocus(80, 80), "jointBothStrong");
  assert.equal(jointFocus(80, 79), "jointMeaningFocus");
  assert.equal(jointFocus(79, 80), "jointWordingFocus");
  assert.equal(jointFocus(0, 0), "jointBothFocus");
});
