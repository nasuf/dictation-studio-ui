import assert from "node:assert/strict";
import test from "node:test";
import { PICKED_LANGUAGE_KEY, UI_LANGUAGES, UI_LANGUAGE_NAMES, browserUiLanguage, pickUiLanguage, pickedUiLanguage, supportedUiLanguage } from "./uiLanguage.ts";

test("only a language chosen here is passed on to a new account", () => {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  } as Storage;
  assert.equal(pickedUiLanguage(), undefined);
  pickUiLanguage("zhTraditional");
  assert.equal(pickedUiLanguage(), "zhTraditional");
  kept.set(PICKED_LANGUAGE_KEY, "xx");
  assert.equal(pickedUiLanguage(), undefined);
  assert.equal(supportedUiLanguage("xx"), "en");
});

test("the browser's first language the interface comes in is used", () => {
  assert.equal(browserUiLanguage(["zh-CN", "en"]), "zh");
  assert.equal(browserUiLanguage(["zh"]), "zh");
  for (const tag of ["zh-TW", "zh-HK", "zh-Hant", "zh-Hant-MO"]) assert.equal(browserUiLanguage([tag]), "zhTraditional");
  assert.equal(browserUiLanguage(["zh-Hans-HK"]), "zh");
  assert.equal(browserUiLanguage(["ko-KR"]), "ko");
  assert.equal(browserUiLanguage(["it-IT", "fr-CH", "en"]), "fr");
  assert.equal(browserUiLanguage(["it", "pt-BR"]), "en");
  assert.equal(browserUiLanguage([]), "en");
  assert.deepEqual(Object.keys(UI_LANGUAGE_NAMES), UI_LANGUAGES);
});
