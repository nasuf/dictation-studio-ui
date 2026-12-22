import { test } from "node:test";
import assert from "node:assert/strict";
import { leftDictation, reportBadgeWatcher, REPORTS_PATH } from "./reportBadge.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

test("only leaving a specific video triggers the practice check", () => {
  const video = "/dictation/video/channel/id";
  assert.equal(leftDictation(video, REPORTS_PATH), true);
  assert.equal(leftDictation(video, video + "2"), true);
  assert.equal(leftDictation(video, video), false);
  assert.equal(leftDictation("/dictation/video/channel", video), false);
  assert.equal(leftDictation("/dictation/progress", REPORTS_PATH), false);
});

test("coalesces changes, hides background work and polls only while a report is pending", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let visible = false;
  let calls = 0;
  const unread: boolean[] = [];
  const badge = reportBadgeWatcher({
    visible: () => visible,
    update: (value) => unread.push(value),
    load: async () => {
      calls++;
      return { unread: calls === 2, pending: calls === 1 };
    },
  });
  badge.changed();
  t.mock.timers.tick(10_000);
  assert.equal(calls, 0);
  visible = true;
  badge.foreground();
  badge.changed();
  badge.changed();
  t.mock.timers.tick(200);
  await flush();
  assert.equal(calls, 1);
  t.mock.timers.tick(4_000);
  await flush();
  assert.deepEqual(unread, [false, true]);
  badge.foreground();
  t.mock.timers.tick(10_000);
  assert.equal(calls, 2);
  t.mock.timers.tick(30_000);
  badge.foreground();
  t.mock.timers.tick(200);
  await flush();
  assert.deepEqual(unread, [false, true, false]);
  t.mock.timers.tick(300_000);
  assert.equal(calls, 3);
  badge.dispose();
});

test("a mark-read event supersedes an in-flight response, and signing out invalidates requests", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const updates: boolean[] = [];
  let finish!: (value: { unread: boolean; pending: boolean }) => void;
  let calls = 0;
  const badge = reportBadgeWatcher({
    visible: () => true,
    update: (value) => updates.push(value),
    load: () => {
      calls++;
      return new Promise((resolve) => { finish = resolve; });
    },
  });
  t.mock.timers.tick(1);
  badge.changed();
  t.mock.timers.tick(500);
  assert.equal(calls, 1);
  finish({ unread: true, pending: false });
  await flush();
  assert.deepEqual(updates, []);
  t.mock.timers.tick(200);
  assert.equal(calls, 2);
  badge.dispose();
  finish({ unread: true, pending: true });
  await flush();
  t.mock.timers.tick(300_000);
  assert.equal(calls, 2);
  assert.deepEqual(updates, []);
});

test("a stuck report cannot start an unlimited polling loop", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const badge = reportBadgeWatcher({
    visible: () => true, update: () => {},
    load: async () => {
      calls++;
      return { unread: false, pending: true };
    },
  });
  for (let step = 0; step < 20; step++) {
    t.mock.timers.tick(180_000);
    await flush();
  }
  assert.equal(calls, 7);
  badge.dispose();
});
