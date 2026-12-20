import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBatchVisibility } from "./videoVisibility.ts";

const requested = [{ video_id: "a", title: "A" }, { video_id: "b", title: "B" }];
const saved = requested.map((v) => ({ ...v, visibility: "public" }));
const response = {
  results: [{ video_id: "b", success: true }, { video_id: "a", success: true }],
  success_count: 2,
  error_count: 0,
};

test("visibility results stay attached to the right video when replies arrive out of order", () => {
  const result = checkBatchVisibility(requested, response, saved, "public");
  assert.equal(result.complete, true);
  assert.deepEqual(result.rows.map((r) => r.video_id), ["a", "b"]);
});

test("a missing batch result cannot appear as a success even when the video was already public", () => {
  const partial = { ...response, results: response.results.slice(0, 1) };
  const result = checkBatchVisibility(requested, partial, saved, "public");
  assert.equal(result.complete, false);
  assert.deepEqual(result.rows.map((r) => r.status), ["error", "success"]);
});

test("a stale or deleted video cannot produce a successful publication", () => {
  const stale = [saved[0], { ...saved[1], visibility: "private" }];
  for (const after of [stale, saved.slice(0, 1)]) {
    const result = checkBatchVisibility(requested, response, after, "public");
    assert.equal(result.complete, false);
    assert.equal(result.rows[1].status, "error");
  }
});

test("failed batch entries retain the backend reason", () => {
  const failed = {
    ...response,
    results: [response.results[1], { video_id: "b", success: false, message: "Failed to save" }],
    error_count: 1,
  };
  const result = checkBatchVisibility(requested, failed, saved, "public");
  assert.equal(result.complete, false);
  assert.equal(result.rows[1].message, "Failed to save");
});
