import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { coachI18n } from "./coachI18n.ts";
import { diagnosisI18n } from "./diagnosisI18n.ts";
import { guideI18n } from "./guideI18n.ts";
import de from "./locales/de.ts";
import es from "./locales/es.ts";
import fr from "./locales/fr.ts";
import { packI18n } from "./packI18n.ts";
import { plansI18n } from "./plansI18n.ts";
import { reportI18n } from "./reportI18n.ts";

// i18n.ts starts the library when imported, so take the English texts from its source
const source = readFileSync(new URL("./i18n.ts", import.meta.url), "utf8");
const start = source.indexOf("const enTranslations = {") + "const enTranslations = ".length;
const own = new Function(`return ${source.slice(start, source.indexOf("\n};", start) + 2)}`)() as Record<string, string>;
const english: Record<string, string> = { ...own, ...coachI18n.en, ...diagnosisI18n.en, ...packI18n.en, ...plansI18n.en, ...guideI18n.en, ...reportI18n.en };

const parts = (text: string) => (text.match(/\{\{[^}]*\}\}|<\/?\w[^>]*>/g) ?? []).sort();

for (const [language, texts] of Object.entries({ es, fr, de } as Record<string, Record<string, string>>)) {
  test(`${language} has every text, with the same placeholders and tags`, () => {
    assert.deepEqual(Object.keys(english).filter((key) => !texts[key]?.trim()), [], "missing");
    assert.deepEqual(Object.keys(texts).filter((key) => !(key in english)), [], "no longer used");
    for (const key of Object.keys(english)) assert.deepEqual(parts(texts[key]), parts(english[key]), key);
  });
}
