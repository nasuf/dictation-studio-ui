import assert from "node:assert/strict";
import { test } from "node:test";
import { refinementFields, refinementLabel } from "./videoRefinement.ts";

test("a saved edit can reset approval without losing its algorithm and method", () => {
  const saved = {
    is_refined: false, refine_method: "hybrid", refine_version: "v6.2", refined_at: null,
    title: "Unrelated data", video_id: "other",
  } as const;
  const updated = {
    ...{ is_refined: true, refined_at: 300, title: "Keep", video_id: "selected" },
    ...refinementFields(saved),
  };
  assert.equal(refinementLabel(updated), "Hybrid · v6.2");
  assert.deepEqual(updated, {
    is_refined: false, refine_method: "hybrid", refine_version: "v6.2", refined_at: null,
    title: "Keep", video_id: "selected",
  });
});

test("legacy status does not imply a version or method", () => {
  assert.equal(refinementLabel({ is_refined: true }), "");
  assert.equal(refinementLabel({ is_refined: true, refine_method: "manual" }), "Manual");
  assert.equal(refinementLabel({ is_refined: false, refine_version: "v6.2" }), "v6.2");
  assert.deepEqual(refinementFields({ is_refined: false }), {
    is_refined: false, refine_method: null, refine_version: null, refined_at: null,
  });
});

test("automatic acceptance keeps the server's millisecond timestamp", () => {
  const saved = {
    is_refined: true, refine_method: "auto", refine_version: "v6.2", refined_at: 1797822000000,
  } as const;
  assert.equal(refinementLabel(saved), "Auto · v6.2");
  assert.deepEqual(refinementFields(saved), saved);
});
