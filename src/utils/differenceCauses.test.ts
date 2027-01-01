import assert from "node:assert/strict";
import test from "node:test";
import { coachEvent } from "./coach.ts";
import { causeKey } from "./differenceCauses.ts";
import { koreanSound } from "./eastAsian.ts";
import { europeanSound } from "./europeanLanguages.ts";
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

test("Chinese only separates long gaps from single differences", () => {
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

const pairs = (transcript: string, userInput: string, language: string) =>
  answer(transcript, userInput, language).wrongWords.map(({ word, typed }) => `${typed ?? "-"}>${word}`);

test("Japanese answers are compared word by word, with particles and endings apart", () => {
  const said = "昨日は友達と新しい映画を見ました。";
  assert.deepEqual(causes(said, "昨日は友達と新しい映画見ます", "ja"), ["weak", "ending"]);
  assert.deepEqual(pairs(said, "昨日は友達と新しい映画見ます", "ja"), ["映画>映画を", "見ます>見ました"]);
  assert.deepEqual(causes("駅の前に大きな病院があります。", "駅の前に大きな美容院があります", "ja"), ["sound"]);
  assert.deepEqual(pairs("コーヒーを飲みながら本を読んでいます。", "コーヒを飲みながら本が読んでいます", "ja"), ["コーヒ>コーヒー", "本が>本を"]);
  assert.deepEqual(causes("家に帰ってご飯を食べました。", "いえにかえってごはんを食べました", "ja"), ["spelling"]);
  assert.deepEqual(causes("みなさんの気持ちは大切です。", "みなさんの気持ちは です", "ja"), ["word"]);
  assert.deepEqual(causes("別に留学しなくてもいいです。", "別で留学しなくてもいいです", "ja"), ["weak"]);
  assert.deepEqual(causes(said, said, "ja"), []);
  assert.deepEqual(causes("昨日は友達と新しい映画を見ましたがとても面白かったです。", "昨日は", "ja"), ["gap"]);
});

test("Korean answers separate particles, endings and spellings that sound the same", () => {
  assert.deepEqual(pairs("어제 친구와 새로운 영화를 봤어요.", "어제 친구 새로운 영화가 봐요", "ko"), ["친구>친구와", "영화가>영화를", "봐요>봤어요"]);
  assert.deepEqual(causes("어제 친구와 새로운 영화를 봤어요.", "어제 친구 새로운 영화가 봐요", "ko"), ["weak", "ending"]);
  assert.deepEqual(causes("날씨가 좋아요", "날씨가 조아요", "ko"), ["spelling"]);
  assert.deepEqual(causes("저는 사과를 샀어요", "저는 사고를 샀어요", "ko"), ["sound"]);
  // 먹는 is a verb form: after a consonant the particle would be 은
  assert.deepEqual(causes("밥을 먹는 사람", "밥을 먹은 사람", "ko"), ["ending"]);
  assert.deepEqual(causes("그는 준비를 합니다", "그는 준비를 했습니다", "ko"), ["ending"]);
  assert.deepEqual(causes("학교에서 공부해요", "공부해요", "ko"), ["word"]);
  for (const [a, b] of [["좋아요", "조아요"], ["같이", "가치"], ["국물", "궁물"], ["학교", "학꾜"], ["안 돼", "안 되"]]) {
    assert.equal(koreanSound(a), koreanSound(b), a);
  }
  assert.notEqual(koreanSound("사과"), koreanSound("사고"));
});

test("only spellings that sound the same count as spelling in Spanish, French and German", () => {
  assert.deepEqual(causes("Es un libro muy pesado.", "es un libro muy posado", "es"), ["sound"]);
  assert.deepEqual(causes("La vaca come hierba.", "la baca come hierba", "es"), ["spelling"]);
  assert.deepEqual(causes("Il mange du poisson.", "il mange du poison", "fr"), ["sound"]);
  assert.deepEqual(causes("C'est une belle photo.", "c'est une belle foto", "fr"), ["spelling"]);
  assert.deepEqual(causes("Er fährt mit dem Rad.", "er fährt mit dem Rat", "de"), ["spelling"]);
  assert.deepEqual(causes("Der Bruder kommt.", "der Breder kommt", "de"), ["sound"]);
  assert.notEqual(europeanSound("perro", "es"), europeanSound("pero", "es"));
});

test("Japanese and Korean have their own names for some types", () => {
  assert.equal(causeKey("weak", "ja"), "reportCause_weak_particles");
  assert.equal(causeKey("ending", "ko"), "reportCause_ending_verbs");
  assert.equal(causeKey("spelling", "ko"), "reportCause_spelling");
  assert.equal(causeKey("weak", "fr"), "reportCause_weak");
});

test("a Japanese time word in kana is a spelling, not a weakness with time words", () => {
  const kana = answer("昨日は友達と映画を見ました。", "きのうは友達と映画を見ました", "ja");
  assert.deepEqual(kana.details.causes, ["spelling"]);
  assert.deepEqual(kana.details.skills.time, [1, 1]);
  assert.ok(!kana.errors.includes("time"));
  const missed = answer("昨日は友達と映画を見ました。", "友達と映画を見ました", "ja");
  assert.deepEqual(missed.details.skills.time, [0, 1]);
});
