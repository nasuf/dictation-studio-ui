import assert from "node:assert/strict";
import test from "node:test";
import { coachEvent } from "./coach.ts";
import { gradeAnswer } from "./grading.ts";

const answer = (transcript: string, userInput: string, language = "en") =>
  coachEvent(0, { transcript, userInput, start: 0, end: 10, language }, false);
const causes = (transcript: string, userInput: string, language?: string) =>
  answer(transcript, userInput, language).details.causes;

test("a stretch left out is one gap, not a mistake on each word in it", () => {
  const event = answer("As a BBC war correspondent, Fergal witnessed some of the most violent events in recent history.", "As a BBC.");
  assert.deepEqual(event.details.causes, ["gap"]);
  assert.equal(event.details.done, false);
  assert.equal(event.details.gap, 13);
  assert.deepEqual(event.errors, []);
  assert.deepEqual(event.wrongWords, []);
  assert.deepEqual(event.details.skills.functionWords, [2, 2]);
  assert.equal(event.details.skills.longWords, undefined);
});

test("a short omission still counts against the words that were left out", () => {
  const { details, errors } = answer("Far and away, the worst part of remote work is video calls.", "Far away the worst part of remote work is video calls");
  assert.ok(details.done);
  assert.equal(details.gap, 0);
  assert.deepEqual(details.causes, ["weak"]);
  assert.deepEqual(errors, ["functionWords"]);
  assert.deepEqual(details.skills.functionWords, [3, 4]);
});

test("words joined or split by a space alone are equal", () => {
  for (const [a, b] of [["Hi, this is MinuteEarth today.", "hi this is minute earth today"],
    ["We walked to the frontline.", "we walked to the front line"], ["He was on stage again.", "he was onstage again"]]) {
    assert.equal(gradeAnswer(b, a).completionPercentage, 100);
    assert.equal(gradeAnswer(a, b).completionPercentage, 100);
  }
  assert.ok(gradeAnswer("Kranken Haus", "Krankenhaus", "de").completionPercentage < 100);
});

test("names come from the subtitle, never from what the learner typed or a sentence start", () => {
  assert.ok(!answer("we had endless video calls.", "we had endless video Hmm").errors.includes("entities"));
  assert.equal(answer("It was over. Excited people left.", "it was over people left").details.skills.entities, undefined);
  assert.deepEqual(answer("We met Fergal there.", "we met the there").details.skills.entities, [0, 1]);
});

test("each kind of difference is told apart", () => {
  assert.deepEqual(causes("It flips on its head.", "it flips on it's head"), ["spelling"]);
  assert.deepEqual(causes("I was dreading it.", "i was dreeding it"), ["spelling"]);
  assert.deepEqual(causes("The key is to be intentional.", "the key is to be attentional"), ["sound"]);
  assert.deepEqual(causes("She walked home.", "she walk home"), ["ending"]);
  assert.deepEqual(causes("He sold an ice box.", "he sold a nice box"), ["boundary"]);
  assert.deepEqual(causes("He built a boundary quickly.", "he built a cat quickly"), ["word"]);
  assert.deepEqual(causes("She walked home.", "She walked home"), []);
});

test("Chinese and Japanese only separate long gaps from single differences", () => {
  assert.deepEqual(causes("我们今天下午一起去公园散步", "我们", "zh"), ["gap"]);
  assert.deepEqual(causes("我们今天去公园", "我们今天去花园", "zh"), ["word"]);
});

test("European languages use their own word lists", () => {
  assert.deepEqual(causes("Ella vive en la ciudad.", "ella vive la ciudad", "es"), ["weak"]);
  assert.deepEqual(causes("Il cherche une grande maison.", "il cherche une grand maison", "fr"), ["ending"]);
});

test("a second listen is neither a first answer nor marked as an ordinary one", () => {
  const event = coachEvent(3, { transcript: "Go home.", userInput: "go home", start: 0, end: 1 }, false, { plays: 2, rate: 0.75, second: true });
  assert.equal(event.review, true);
  assert.deepEqual([event.details.plays, event.details.rate, event.details.second], [2, 0.75, true]);
});
