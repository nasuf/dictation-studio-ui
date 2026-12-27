import assert from "node:assert/strict";
import test from "node:test";
import { PICKED_LANGUAGE_KEY, pickUiLanguage, pickedUiLanguage, supportedUiLanguage } from "./uiLanguage.ts";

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
