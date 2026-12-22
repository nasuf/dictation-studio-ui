import { test } from "node:test";
import assert from "node:assert/strict";
import { isRetelling, reviewError, scoredResult, watchSemanticReview, type SemanticReviewReceipt } from "./semanticReview.ts";
import { coachI18n } from "./coachI18n.ts";

const clip = { title: "test", transcript: "We won.", channelId: "ch", videoId: "v1", index: 3, transcriptVersion: "v2", start: 0, end: 1 };
const result = { main_idea: 0, details: 0, accuracy: 0, score: 0, feedback: "Check the result", points: [] };
const pending: SemanticReviewReceipt = { status: "pending", id: 10, attemptsLeft: 1, result: null };
const ready: SemanticReviewReceipt = { ...pending, status: "ready", result };
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

class Page extends EventTarget {
  hidden = false;
  show(visible: boolean) {
    this.hidden = !visible;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

test("mixed plans follow each clip's mode and legacy drills stay word-by-word", () => {
  assert.equal(isRetelling(clip), false);
  assert.equal(isRetelling(clip, "semantic"), true);
  assert.equal(isRetelling({ ...clip, mode: "words" }, "semantic"), false);
  assert.equal(isRetelling({ ...clip, mode: "semantic" }, "combined"), true);
});

test("only a valid, ready receipt can advance a plan, including a real zero score", () => {
  assert.equal(scoredResult(pending), null);
  assert.equal(scoredResult({ ...ready, status: "failed" }), null);
  assert.equal(scoredResult({ ...ready, id: 0 }), null);
  assert.equal(scoredResult({ ...ready, result: { ...result, main_idea: 5 } }), null);
  assert.equal(scoredResult({ ...ready, result: { ...result, score: NaN } }), null);
  assert.equal(scoredResult({ ...ready, attemptsLeft: 0 })?.score, 0);
});

test("account and per-sentence limits have distinct feedback in every locale", () => {
  const limit = (error: string) => reviewError({ response: { status: 429, data: { error } } });
  assert.equal(limit("account_limit"), "reviewMonthlyLimit");
  assert.equal(limit("sentence_limit"), "reviewSentenceLimit");
  assert.equal(reviewError({ response: { status: 409 } }), "reviewStale");
  assert.equal(reviewError({ response: { status: 403 } }), "reviewAccessDenied");
  assert.equal(reviewError({}), "reviewRequestFailed");
  for (const [key, value] of Object.entries(coachI18n.en)) {
    if (!key.startsWith("review")) continue;
    for (const locale of Object.values(coachI18n)) {
      assert.ok(locale[key].length);
      assert.deepEqual(locale[key].match(/{{\w+}}/g)?.sort(), value.match(/{{\w+}}/g)?.sort(), key);
    }
  }
});

test("background tabs pause grading checks and only one receipt is delivered", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = new Page();
  const reads: number[] = [];
  const accepted: SemanticReviewReceipt[] = [];
  watchSemanticReview(10, {
    read: async (id) => { reads.push(id); return reads.length === 1 ? pending : ready; },
    visibility: page,
    onResult: (response) => accepted.push(response),
    onPause: () => assert.fail("unexpected stall"),
  });
  page.show(false);
  t.mock.timers.tick(60_000);
  assert.equal(reads.length, 0);
  page.show(true);
  t.mock.timers.tick(250);
  await flush();
  t.mock.timers.tick(2_000);
  await flush();
  page.show(false);
  page.show(true);
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(reads, [10, 10]);
  assert.deepEqual(accepted, [ready]);
});

test("a different receipt, timeout or network failure pauses without submitting again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const kind of ["id", "timeout", "network"]) {
    let paused = 0;
    let polls = 0;
    watchSemanticReview(10, {
      read: async () => {
        polls++;
        if (kind === "network") throw new Error("Offline");
        return kind === "id" ? { ...ready, id: 11 } : pending;
      },
      visibility: new Page(),
      onResult: () => assert.fail("no completed review"),
      onPause: () => { paused++; },
    });
    for (let i = 0; i < 30; i++) {
      t.mock.timers.tick(10_000);
      await flush();
    }
    assert.equal(paused, 1);
    assert.equal(polls, kind === "timeout" ? 24 : 1);
  }
});

test("moving away ignores a late score", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let finish!: (value: SemanticReviewReceipt) => void;
  let count = 0;
  const stop = watchSemanticReview(10, {
    read: () => new Promise((resolve) => { finish = resolve; }),
    visibility: new Page(),
    onResult: () => count++,
    onPause: () => count++,
  });
  t.mock.timers.tick(2000);
  stop();
  finish(ready);
  await flush();
  assert.equal(count, 0);
});
