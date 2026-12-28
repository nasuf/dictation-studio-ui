import assert from "node:assert/strict";
import test from "node:test";
import { afterMistake } from "./afterMistake.ts";

test("sentences play on unless something else was chosen", () => {
  assert.equal(afterMistake(undefined, false), "next");
  assert.equal(afterMistake({}, false), "next");
  assert.equal(afterMistake({ after_mistake: "nonsense" }, false), "next");
  assert.equal(afterMistake({ after_mistake: "stop" }, false), "stop");
});

test("the two earlier settings carry over until a new choice is made", () => {
  assert.equal(afterMistake({}, true), "listen");
  assert.equal(afterMistake({ stop_on_mistake: true }, false), "stop");
  assert.equal(afterMistake({ stop_on_mistake: true }, true), "listen");
  assert.equal(afterMistake({ after_mistake: "next", stop_on_mistake: true }, true), "next");
});
