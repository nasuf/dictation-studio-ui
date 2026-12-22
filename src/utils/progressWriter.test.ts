import { test } from "node:test";
import assert from "node:assert/strict";
import { createProgressWriter } from "./progressWriter.ts";

test("a fifth-answer autosave and either report shortcut share a write, then save later answers in order", async () => {
  const writer = createProgressWriter();
  const sent: number[] = [];
  let complete!: () => void;
  const request = writer.save(5, 20, (duration) => {
    sent.push(duration);
    return new Promise<void>((resolve) => { complete = resolve; });
  });
  assert.equal(writer.save(5, 21, async () => assert.fail("duplicate")), request);
  const later = writer.save(6, 22, async (duration) => sent.push(duration));
  assert.deepEqual(sent, [20]);
  complete();
  await later;
  assert.deepEqual(sent, [20, 2]);
  assert.equal(writer.isDirty(6), false);
  assert.equal(writer.isDirty(7), true);
  assert.equal(writer.saving(), false);
  await writer.save(6, 23, async () => assert.fail("already saved"));
});

test("a rejected save is retryable and a reset starts a new duration clock", async () => {
  const writer = createProgressWriter();
  await assert.rejects(writer.save(1, 12, async () => { throw new Error("offline"); }));
  assert.ok(writer.isDirty(1));
  await writer.save(1, 14, async (duration) => assert.equal(duration, 14));
  writer.resetClock();
  await writer.save(2, 3, async (duration) => assert.equal(duration, 3));
});
