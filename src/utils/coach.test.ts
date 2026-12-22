import { test } from "node:test";
import assert from "node:assert/strict";
import { answerId, coachEvent, focusRows, priorities, reportData } from "./coach.ts";
import { analyzeDictation } from "./weakPoints.ts";

const row = (transcript:string, userInput = transcript) => ({ transcript, userInput, start:1, end:8 });
const opposite = row("The price of a monthly pass increased by five dollars.",
  "The price of a monthly pass decreased by five dollars.");

test("include a high scoring reversal even after twelve lower scoring sentences", async () => {
  const rows = [row("It has been great."), ...Array(15).fill(row("Some really long words here.","words")), opposite,
    row("Thanks."), row("Another one.", "")];
  const analysis = analyzeDictation(rows);
  const selected = focusRows(analysis);
  assert.ok(selected.slice(0,12).some(w => w.typed === opposite.userInput));
  const data = reportData(analysis, rows, "edition");
  assert.equal(data.wrong.length,12);
  assert.deepEqual(data.correctIndexes,[0,17]);
  assert.equal(new Set(data.wrong.map(w => w.index)).size, 12);
  assert.equal(await answerId(rows), await answerId(rows.map(r => ({...r}))));
  assert.notEqual(await answerId(rows), await answerId([...rows.slice(0,-1),row("Another one.")]));
});

test("rank by opportunities and keep retry measurements separate from first answers", () => {
  const stats = analyzeDictation([]);
  stats.skills = { functionWords:{total:200,errors:10},numbers:{total:5,errors:3} };
  assert.equal(priorities(stats)[0][0],"numbers");
  const event = coachEvent(6,opposite,false);
  assert.equal(event.impact,true);
  assert.ok(event.errors.includes("direction"));
  assert.equal(event.review,false);
  assert.ok(event.errors.every(key=>event.keys.includes(key)));
  const retry = coachEvent(6,row(opposite.transcript), true);
  assert.ok(retry.review && retry.score === 100);
  assert.notEqual(event.id,retry.id);
  assert.ok(!("userInput" in event) && !("transcript" in event));
});

test("the long-term profile only keeps bounded contrasts with a reference word", () => {
  const sample = (s: string, answer: string) => coachEvent(0, row(s,answer),false).wrongWords;
  assert.deepEqual(sample("She paid fifteen dollars.", "She paid fifty dollars."), [{word:"fifteen",typed:"fifty"}]);
  assert.deepEqual(sample("We won.", "We almost won."), []);
  assert.deepEqual(sample("It's been a long day.", "It has been a long day."), []);
  assert.deepEqual(sample("我没买书。","我买书。"), [{word:"没"}]);
  assert.deepEqual(sample("He should have told me.", "He should told me."), [{word:"have"}]);
  assert.deepEqual(sample("The car.", "The someone@example.invalid."), [{word:"car"}]);
  const large = sample("one two three four five six seven eight nine ten eleven twelve","wrong");
  assert.ok(large.length <= 10 && large.every(t => t.word.length <= 56));
});
