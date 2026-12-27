import assert from "node:assert/strict";
import test from "node:test";
import { byLanguage, isLearningLanguage, languagesOnOffer, savedLearningLanguage } from "./learningLanguage.ts";
import { TOUR, marksOf, tourStops } from "./guideTour.ts";
import { around, beside, joined, outside } from "./spotlight.ts";

const screen = { width: 1024, height: 768 };
const card = { width: 320, height: 160 };

test("the hole has a margin and never leaves the window", () => {
  assert.deepEqual(around({ left: 100, top: 100, width: 200, height: 50 }, screen), { left: 92, top: 92, width: 216, height: 66 });
  assert.deepEqual(around({ left: 0, top: 700, width: 500, height: 200 }, screen), { left: 0, top: 692, width: 508, height: 76 });
  assert.match(outside({ left: 10, top: 20, width: 30, height: 40 }), /10px 20px, 40px 20px, 40px 60px, 10px 60px, 10px 20px\)$/);
});

test("the card goes where there is room and stays in the window", () => {
  assert.deepEqual(beside({ left: 100, top: 200, width: 400, height: 200 }, card, screen), { left: 516, top: 220 });
  assert.deepEqual(beside({ left: 600, top: 200, width: 400, height: 200 }, card, screen), { left: 264, top: 220 });
  assert.deepEqual(beside({ left: 0, top: 300, width: 1024, height: 200 }, card, screen), { left: 352, top: 124 });
  assert.deepEqual(beside({ left: 0, top: 100, width: 1024, height: 200 }, card, screen), { left: 352, top: 316 });
  assert.equal(beside({ left: 100, top: 740, width: 400, height: 20 }, card, screen).top, 596);
  assert.equal(beside({ left: 0, top: 0, width: 1024, height: 768 }, card, screen).top, 596);
});

test("languages are offered in a fixed order, with their channels counted", () => {
  const channels = ["de", "en", "fr", "de", "xx"].map((language) => ({ language }));
  assert.deepEqual(languagesOnOffer(channels), [
    { language: "en", count: 1 }, { language: "fr", count: 1 }, { language: "de", count: 2 },
  ]);
  assert.deepEqual([...channels].sort(byLanguage).map((c) => c.language), ["en", "fr", "de", "de", "xx"]);
});

test("a choice is only read back when it is one of ours", () => {
  assert.ok(isLearningLanguage("all") && isLearningLanguage("ja"));
  assert.ok(!isLearningLanguage("xx") && !isLearningLanguage(undefined));
  assert.equal(savedLearningLanguage(), null);
});

test("neighbours share one hole", () => {
  assert.equal(joined([]), undefined);
  assert.deepEqual(joined([{ left: 10, top: 100, width: 50, height: 40 }, { left: 12, top: 150, width: 60, height: 40 }]),
    { left: 10, top: 100, width: 62, height: 90 });
});

test("the tour leaves out what the page doesn't show, but always explains the finished sentence", () => {
  assert.deepEqual(tourStops(() => true), [...TOUR]);
  assert.deepEqual(tourStops(() => false), ["sentence"]);
  assert.ok(!tourStops((mark) => mark !== "joint").includes("joint"));
  // One of the two is enough for a shared stop
  assert.deepEqual(tourStops((mark) => mark === "rail-progress"), ["sentence", "words"]);
  assert.deepEqual(marksOf("settings"), ["settings"]);
});
