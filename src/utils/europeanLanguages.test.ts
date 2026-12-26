import assert from "node:assert/strict";
import test from "node:test";
import { europeanCues, spokenNumber } from "./europeanLanguages.ts";
import { gradeAnswer } from "./grading.ts";
import { analyzeDictation, diagnoseSentence } from "./weakPoints.ts";

const score = (typed: string, text: string, language: string) => Math.round(gradeAnswer(typed, text, language).completionPercentage);

test("numbers are said the way each language says them", () => {
  const said = (n: number, language: "de" | "es" | "fr") => spokenNumber(n, language).join(" ");
  assert.equal(said(21, "de"), "einundzwanzig");
  assert.equal(said(2345, "de"), "zweitausenddreihundertfunfundvierzig");
  assert.equal(said(1000000, "de"), "eine million");
  assert.equal(said(31, "es"), "treinta y uno");
  assert.equal(said(100, "es"), "cien");
  assert.equal(said(1500, "es"), "mil quinientos");
  assert.equal(said(71, "fr"), "soixante et onze");
  assert.equal(said(80, "fr"), "quatre vingt");
  assert.equal(said(95, "fr"), "quatre vingt quinze");
  assert.equal(said(1999, "fr"), "mille neuf cent quatre vingt dix neuf");
});

test("figures and written-out numbers count as the same", () => {
  for (const [typed, text, language] of [
    ["ich habe fünf Äpfel", "Ich habe 5 Äpfel.", "de"],
    ["ich habe 25 Euro", "Ich habe fünfundzwanzig Euro.", "de"],
    ["im Jahr neunzehnhundertneunundachtzig", "Im Jahr 1989", "de"],
    ["einhundert Leute", "100 Leute", "de"],
    ["ein Kilo", "1 Kilo", "de"],
    ["zwei Komma fünf Prozent", "2,5 %", "de"],
    ["2000 Menschen", "2.000 Menschen", "de"],
    ["um fünfzehn Uhr dreißig", "um 15:30", "de"],
    ["tengo treinta y cinco años", "Tengo 35 años.", "es"],
    ["doscientas personas", "200 personas", "es"],
    ["el veinte por ciento", "el 20%", "es"],
    ["dos mil", "2.000", "es"],
    ["una hora", "1 hora", "es"],
    ["j'ai vingt et un ans", "J'ai 21 ans.", "fr"],
    ["quatre-vingts euros", "80 €", "fr"],
    ["2000 habitants", "2 000 habitants", "fr"],
    ["deux mille habitants", "2 000 habitants.", "fr"],
    ["le premier mai", "le 1er mai", "fr"],
    ["le vingt-cinquième jour", "le 25e jour", "fr"],
    ["à huit heures trente", "à 8h30", "fr"],
    ["une heure", "1 heure", "fr"],
  ]) assert.equal(score(typed, text, language), 100, `${typed} / ${text}`);
});

test("a different number earns nothing, and signs and decimals are kept", () => {
  assert.ok(score("ich habe sechs Äpfel", "Ich habe 5 Äpfel.", "de") <= 75);
  assert.equal(score("sesenta", "setenta", "es"), 0);
  assert.notEqual(score("2,5", "25", "fr"), 100);
  assert.notEqual(score("5 Grad", "-5 Grad", "de"), 100);
  assert.notEqual(score("20 24", "2024", "de"), 100);
});

test("ordinary sentences match themselves and forgive accents, case and ß", () => {
  assert.equal(score("schon dich zu sehen strasse", "Schön, dich zu sehen! Straße?", "de"), 100);
  assert.equal(score("manana iremos", "¡Mañana iremos!", "es"), 100);
  assert.equal(score("jai mange a l'ecole", "J’ai mangé à l’école.", "fr"), 100);
  assert.equal(score("ma soeur", "Ma sœur", "fr"), 100);
  assert.equal(score("hallo...", "Hallo – hallo", "de"), 50);
});

test("mistakes are sorted by the rules of the language", () => {
  const key = (typed: string, transcript: string, language: string) =>
    diagnoseSentence({ transcript, userInput: typed, start: 0, end: 9, language })?.words.map((w) => w.key);
  assert.deepEqual(key("ich habe das gesehen", "Ich habe das nicht gesehen.", "de"), ["negation"]);
  assert.deepEqual(key("der Mann sieht Hund", "Der Mann sieht den Hund.", "de"), ["functionWords"]);
  assert.deepEqual(key("die kleine Hunde", "Die kleinen Hunde", "de"), ["wordEndings"]);
  // A capital means nothing in German, a name in French
  assert.deepEqual(key("ich sehe ein", "Ich sehe ein Haus", "de"), [null]);
  assert.deepEqual(key("je vais à", "Je vais à Lyon", "fr"), ["entities"]);
  assert.deepEqual(key("no tengo", "No tengo nada", "es"), ["negation"]);
  assert.deepEqual(key("ella habla", "Ella hablaba", "es"), ["wordEndings"]);
  assert.deepEqual(key("vengo lunes", "Vengo mañana", "es"), ["time"]);
  assert.deepEqual(key("ecole est fermee", "L'école est fermée", "fr"), ["contractions"]);
  assert.deepEqual(key("il mange", "Il ne mange pas", "fr"), ["functionWords", "negation"]);
  assert.deepEqual(key("cinco libros", "6 libros", "es"), ["numbers"]);
});

test("without a language, or in English, nothing changes", () => {
  const rows = [{ transcript: "I don't have 5 cars.", userInput: "I have five car", start: 0, end: 2 }];
  assert.deepEqual(analyzeDictation(rows), analyzeDictation(rows.map((row) => ({ ...row, language: "en" }))));
  assert.equal(score("I have five cars", "I have 5 cars.", "en"), 100);
});

test("the lists handed to the service are folded", () => {
  for (const cues of Object.values(europeanCues())) {
    for (const words of Object.values(cues)) {
      if (Array.isArray(words)) assert.ok(words.length && words.every((word) => word === word.toLowerCase().normalize("NFD").replace(/\p{M}|ß/gu, "")));
    }
  }
});
