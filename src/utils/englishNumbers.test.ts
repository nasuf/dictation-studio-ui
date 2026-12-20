import assert from "node:assert/strict";
import { test } from "node:test";

import { dictationProgress, gradeAnswer } from "./grading.ts";

function equivalent(a: string, b: string) {
  const left = gradeAnswer(a, b);
  const right = gradeAnswer(b, a);
  for (const grade of [left, right]) {
    assert.equal(grade.completionPercentage, 100, a + " / " + b);
    assert.ok(grade.originalInputResult.every((t) => t.isCorrect), a);
    assert.ok(grade.transcriptResult.every((t) => t.isCorrect), b);
  }
  assert.equal(left.units, right.units);
}

function different(a: string, b: string) {
  for (const [input, expected] of [[a, b], [b, a]]) {
    const grade = gradeAnswer(input, expected);
    assert.ok(grade.completionPercentage < 100, input + " / " + expected);
    assert.ok(grade.originalInputResult.concat(grade.transcriptResult).some((t) => !t.isCorrect));
  }
}

test("grouped numbers and British and American readings have identical scores", () => {
  equivalent("1,300", "one thousand three hundred");
  equivalent("1,300%", "thirteen hundred percent");
  equivalent("1,300,000%", "one million three hundred thousand percent");
  equivalent("171,146", "a hundred and seventy-one thousand one hundred and forty-six");
  equivalent("the last 150 years", "the last hundred and fifty years");
  equivalent("150,000", "one hundred and fifty thousand");
  equivalent("100 liters in 10 minutes", "a hundred liters in ten minutes");
});

test("English date readings without changing identifiers", () => {
  equivalent("2024", "twenty twenty-four");
  equivalent("In 2024!", "In two thousand and twenty four.");
  equivalent("1994", "nineteen ninety-four");
  equivalent("18th-century", "eighteenth century");
  equivalent("April 20, 2024", "April twenty, twenty twenty-four");
  equivalent("21st birthday", "twenty first birthday");
  equivalent("in his 40's", "in his forties");
  different("ADAM20", "Adam twenty");
  different("001", "one");
  different("1,23", "123");
  different("1.2.3", "123");
  different("11st", "eleventh");
});

test("decimal digits, fractions and percentages are still visible verbatim", () => {
  equivalent("1.6 million", "one point six million");
  equivalent("1.06", "one point zero six");
  equivalent(".0003 and .0025 percent", "0.0003 and 0.0025%");
  equivalent("20%", "twenty percent");
  equivalent("2/3rds", "two thirds");
  equivalent("2/3", "two-thirds");
  equivalent("1/2", "a half");
  equivalent("3/4", "three quarters");
  equivalent("¼", "a quarter");
  const g = gradeAnswer("one point six percent!", "1.6%.");
  assert.deepEqual(g.transcriptResult.map((t) => t.word), ["1.6%."]);
  assert.deepEqual(g.originalInputResult.map((t) => t.word), ["one", "point", "six", "percent!"]);
  assert.equal(g.units, 4);
});

test("currency, measurement symbols and compound modifiers", () => {
  equivalent("$500.", "five hundred dollars");
  equivalent("£5,000", "five thousand pounds");
  equivalent("£5,000 debt", "five-thousand-pound debt");
  equivalent("€1", "one euro");
  equivalent("$1,700", "seventeen hundred dollars");
  equivalent("70cm", "seventy centimeters");
  equivalent("4 pound, 2 kilo", "four-pound, two-kilo");
  equivalent("−3", "minus three");
});

test("changed magnitude, unit, sign or negation never earns full credit", () => {
  different("20", "21");
  different("20%", "20");
  different("20%", "21%");
  different("20%", "twenty dollars");
  different("1,300%", "13%");
  different("2000", "2024");
  different("1.6", "16");
  different("1.6", "1.06");
  different("1.6", "1.66");
  different("20 and 1", "21");
  different("100 30", "130");
  different("100 and 5", "105");
  different("10 and 20", "10 20");
  different("-5", "5");
  different("5", "+5");
  different("5 kilograms", "5 pounds");
  different("500", "$500");
  different("2/3", "2/4");
  different("4/5", "4");
  different("20 1", "20");
  different("The cost is $500", "The cost is £500");
  different("70 cm", "70");
  different("70cm", "70km");
  different("70cm", "70");
  different("I have not seen it", "I have seen it");
  different("You can't do it.", "You can do it.");
  different("I never took 20.", "I took 20.");
});

test("an equivalent numeric answer cannot change dictation weight or mask an unfinished sentence", () => {
  const first = { transcript: "It is 20%." };
  const next = { transcript: "Yes.", userInput: "Yes." };
  const total = dictationProgress([first, next]);
  assert.equal(total.completion, 20);
  const typed = dictationProgress([{ ...first, userInput: "it is twenty percent" }, next]);
  assert.deepEqual(typed, { completion: 100, accuracy: 100 });
  assert.equal(gradeAnswer("hello hello world", "Hello world").completionPercentage, 100);
});

test("CJK and Hangul retain their character-based weighting", () => {
  equivalent("你好，世界！", "你好世界");
  equivalent("日本語 5", "日本語 5");
  equivalent("공부 20", "공부 20");
  assert.equal(gradeAnswer("你好500", "你好500").units, 3);
  assert.equal(gradeAnswer("공부 100", "공부 100").units, 4);
});

test("different values cannot be accepted through the free-extra-word rule", () => {
  const samples = [
    "1", "2", "4", "10", "12", "20", "21", "100", "110", "150", "200", "500", "1000", "2010", "2024", "102000",
    "1.1", "1.11", "1.21", "0.004", "0.04", "0.4", "1/3", "2/3", "4/5", "1/20", "20%", "$1", "$100",
    "£100", "€100", "-1", "-2", "4kg", "4cm",
  ];
  for (const [i, left] of samples.entries()) {
    for (const right of samples.slice(i + 1)) different(left, right);
  }
});

test("quick dictation exchanges retain each number, operator and answer", () => {
  equivalent("What's 2+2? 4!", "What is two plus two? Four!");
  equivalent("2 + 2", "two plus two");
  equivalent("What's 2+2? 4! What's 4 plus 4? 8! What's 8 minus 3? Uh, 5!",
    "what is two plus two four what's four plus four eight what's eight minus three uh five");
  different("2+2", "22");
  different("2+2", "2-2");
  different("2+2", "2 plus 3");
  different("2+2", "2 minus 2");
});
