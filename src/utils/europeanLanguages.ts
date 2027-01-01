// What German, Spanish and French need for scoring and for sorting mistakes: figures against numbers
// written out, and the words that carry negation, time, direction and so on. The language comes from the
// channel, because the script alone cannot tell these from English.
// scripts/build_history_grader.sh copies the word lists to the service, which picks exercises with them.

export type EuropeanLanguage = "de" | "es" | "fr";
export const isEuropean = (language?: string): language is EuropeanLanguage =>
  language === "de" || language === "es" || language === "fr";

// Accents and case are never counted as mistakes, so every comparison uses this form.
export const fold = (word: string) => word.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/ß/g, "ss").replace(/œ/g, "oe").replace(/æ/g, "ae");

const list = (words: string) => words.split(" ");
const DE_ONES = list("null eins zwei drei vier funf sechs sieben acht neun zehn elf zwolf dreizehn vierzehn funfzehn sechzehn siebzehn achtzehn neunzehn");
const DE_TENS = list("- - zwanzig dreissig vierzig funfzig sechzig siebzig achtzig neunzig");
const ES_ONES = list("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve " +
  "veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve");
const ES_TENS = list("- - - treinta cuarenta cincuenta sesenta setenta ochenta noventa");
const ES_HUNDREDS = list("- ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos");
const FR_ONES = list("zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize");
const FR_TENS = list("- - vingt trente quarante cinquante soixante");

// Whole numbers below a thousand million as they are said, in folded words. French tens and Spanish
// compounds give several words, German a single one.
function deBelowThousand(n: number): string {
  if (n < 20) return DE_ONES[n];
  if (n < 100) return (n % 10 ? (n % 10 === 1 ? "ein" : DE_ONES[n % 10]) + "und" : "") + DE_TENS[Math.floor(n / 10)];
  const head = Math.floor(n / 100);
  return (head === 1 ? "" : DE_ONES[head]) + "hundert" + (n % 100 ? deBelowThousand(n % 100) : "");
}
function esBelowThousand(n: number): string[] {
  if (n < 30) return [ES_ONES[n]];
  if (n < 100) return [ES_TENS[Math.floor(n / 10)], ...(n % 10 ? ["y", ES_ONES[n % 10]] : [])];
  if (n === 100) return ["cien"];
  return [ES_HUNDREDS[Math.floor(n / 100)], ...(n % 100 ? esBelowThousand(n % 100) : [])];
}
function frBelowThousand(n: number): string[] {
  if (n < 17) return [FR_ONES[n]];
  if (n < 20) return ["dix", FR_ONES[n - 10]];
  if (n < 70) return [FR_TENS[Math.floor(n / 10)], ...(n % 10 === 1 ? ["et", "un"] : n % 10 ? [FR_ONES[n % 10]] : [])];
  if (n < 80) return ["soixante", ...(n === 71 ? ["et"] : []), ...frBelowThousand(n - 60)];
  if (n < 100) return ["quatre", "vingt", ...(n > 80 ? frBelowThousand(n - 80) : [])];
  return [...(n < 200 ? [] : [FR_ONES[Math.floor(n / 100)]]), "cent", ...(n % 100 ? frBelowThousand(n % 100) : [])];
}
export function spokenNumber(n: number, language: EuropeanLanguage): string[] {
  const millions = Math.floor(n / 1e6), thousands = Math.floor(n / 1000) % 1000, rest = n % 1000;
  if (language === "de") {
    const words = millions ? [millions === 1 ? "eine" : deBelowThousand(millions), "million"] : [];
    if (thousands || rest || !millions) {
      words.push((thousands ? (thousands === 1 ? "" : deBelowThousand(thousands).replace(/eins$/, "ein")) + "tausend" : "") +
        (rest || !thousands ? deBelowThousand(rest) : ""));
    }
    return words;
  }
  const below = language === "es" ? esBelowThousand : frBelowThousand;
  return [
    ...(millions ? [...(millions === 1 ? ["un"] : below(millions)), "million"] : []),
    ...(thousands ? [...(thousands === 1 ? [] : below(thousands)), language === "es" ? "mil" : "mille"] : []),
    ...(rest || !n ? below(rest) : []),
  ];
}

// One key for the forms of the same number or unit: "cents"/"cent", "doscientas"/"doscientos"
function canonical(word: string, language: EuropeanLanguage): string {
  if (/^(?:euros?|dollars?|dolar(?:es)?)$/.test(word)) return word.startsWith("e") ? "euro" : "dollar";
  if (/^(?:millionen|millions|millon|millones)$/.test(word)) return "million";
  if (language === "de") return word.replace(/^ein(?=hundert|tausend)/, "").replace(/(hundert|tausend)und(?=[a-z])/, "$1");
  if (language === "fr") return /^(?:cents|vingts|heures)$/.test(word) ? word.slice(0, -1) : word;
  if (/^veintiuna?$/.test(word)) return "veintiuno";
  return word.replace(/^((?:dosc|tresc|cuatroc|seisc|setec|ochoc|novec)ient|quinient)as$/, "$1os");
}

// "1" can stand for the article too: "1 Kilo" is said "ein Kilo", "une heure" is often written "1 heure"
const ONE = "@1";
const ONE_WORDS = {
  de: new Set(list("eins ein eine einen einem einer")), es: new Set(list("un uno una")), fr: new Set(list("un une")),
};
export const sameNumber = (a: string, b: string, language: EuropeanLanguage) =>
  (a === ONE && ONE_WORDS[language].has(b)) || (b === ONE && ONE_WORDS[language].has(a));

const POINT = { de: "komma", es: "coma", fr: "virgule" };
const PERCENT = { de: ["prozent"], es: ["por", "ciento"], fr: ["pour", "cent"] };
const MONEY: Record<string, string> = { "€": "euro", $: "dollar" };
const spoken = (digits: string, language: EuropeanLanguage) =>
  Number(digits) === 1 ? [ONE] : spokenNumber(Number(digits), language);

function frenchOrdinal(n: number, suffix: string): string[] {
  if (n === 1) return [/^r?e$/.test(suffix) ? "premiere" : "premier"];
  const words = frBelowThousand(n), last = words.pop()!;
  return [...words, last === "cinq" ? "cinquieme" : last === "neuf" ? "neuvieme" : last.replace(/e$/, "") + "ieme"];
}

// The spoken words of a token holding a figure. Undefined when it holds none, the token itself when its
// form is not known, so that a sign or a decimal is never silently lost.
function figureKeys(token: string, language: EuropeanLanguage): string[] | undefined {
  const symbol = /^([%€$])[.,!?;:…"'”“»)\]]*$/.exec(token)?.[1];
  if (symbol) return symbol === "%" ? PERCENT[language] : [MONEY[symbol]];
  if (!/\d/.test(token)) return;
  const text = token.toLowerCase().replace(/^["'“„«¿¡([]+|[.,!?;:…"'”“»)\]]+$/g, "");
  const time = /^(\d{1,2})(h|:)(\d{2})?$/.exec(text);
  if (time && +time[1] < 25 && (time[3] || time[2] === "h")) {
    const minutes = +(time[3] ?? 0) ? spokenNumber(+time[3], language) : [];
    if (language === "de") return [...spoken(time[1], language), "uhr", ...minutes];
    if (language === "fr") return [...spoken(time[1], language), "heure", ...minutes];
    return [...spoken(time[1], language), ...(minutes.length ? ["y", ...minutes] : [])];
  }
  const rank = language === "fr" && /^(\d{1,3})(er|re|ere|ère|e|eme|ème)$/.exec(text);
  if (rank && +rank[1]) return frenchOrdinal(+rank[1], rank[2]);
  const amount = /^([+−-]?)([€$]?)(\d+(?:[.,]\d{3})*)(?:[.,](\d{1,6}))?(%|€|\$)?$/.exec(text);
  if (!amount || amount[3].replace(/\D/g, "").length > 9) return /^[\d.,:/%€$+−-]+$/.test(text) ? [text] : undefined;
  const [, sign, before, whole, decimals, after] = amount;
  const digits = whole.replace(/\D/g, "");
  // A code or a phone number, not an amount
  if (/^0\d/.test(digits)) return [text];
  const year = language === "de" && /^1[1-9]\d\d$/.test(whole);
  const words = year ? [deBelowThousand(+whole.slice(0, 2)) + "hundert" + (+whole.slice(2) ? deBelowThousand(+whole.slice(2)) : "")]
    : spoken(digits, language);
  if (sign) words.unshift(sign === "+" ? "plus" : language === "fr" ? "moins" : language === "es" ? "menos" : "minus");
  if (decimals) {
    words.push(POINT[language], ...(language === "de" || decimals.startsWith("0") || decimals.length > 2
      ? Array.from(decimals).flatMap((d) => spokenNumber(+d, language)) : spokenNumber(+decimals, language)));
  }
  if (after === "%") words.push(...PERCENT[language]);
  const money = MONEY[before] ?? MONEY[after ?? ""];
  if (money) words.push(money);
  return words;
}

// The comparable words of one displayed token
export function europeanKeys(token: string, language: EuropeanLanguage): string[] {
  const whole = figureKeys(token, language);
  if (whole) return whole;
  return token.split(/[-‐‑–—/]+/).flatMap((part) => {
    const word = fold(part).replace(/[^\p{L}\p{N}]/gu, "");
    return figureKeys(part, language) ?? (word ? [canonical(word, language)] : []);
  });
}

// "2 000" is one number written with a space: its first token stands for the whole.
export function groupedFigures(tokens: string[], language: EuropeanLanguage): Map<number, string> {
  const groups = new Map<number, string>();
  for (let i = 0; i < tokens.length; i++) {
    if (!/^[€$]?[1-9]\d{0,2}$/.test(tokens[i]) || !/^\d{3}(?!\d)/.test(tokens[i + 1] ?? "")) continue;
    let j = i + 1, text = tokens[i];
    while (/^\d{3}(?!\d)/.test(tokens[j] ?? "")) {
      text += tokens[j];
      groups.set(j, "");
      if (!/^\d{3}$/.test(tokens[j++])) break;
    }
    if (figureKeys(text, language)) groups.set(i, text);
    i = j - 1;
  }
  return groups;
}

const NUMBERS = Object.fromEntries((["de", "es", "fr"] as const).map((language) => {
  const words = new Set(Array.from({ length: 101 }, (_, n) => spokenNumber(n, language)).flat());
  ["y", "et", "un", "eins", "uno"].forEach((word) => words.delete(word));
  list("million milliarde milliard mil mille cien ciento hundert tausend " + ES_HUNDREDS.slice(1).join(" ")).forEach((word) => words.add(word));
  return [language, words];
})) as Record<EuropeanLanguage, Set<string>>;
// Takes a folded word
export const isNumberWord = (word: string, language: EuropeanLanguage) =>
  /\d|^@1$/.test(word) || NUMBERS[language].has(canonical(word, language)) ||
  (language === "de" && /^[a-z]*(?:hundert|tausend)[a-z]*$/.test(word) && !/^(?:jahr|hunderte|tausende)/.test(word));

type Cue = "functionWords" | "roles" | "modals" | "negation" | "time" | "direction" | "degree" | "relations"
  | "contrast" | "cause" | "condition";

// Kept small, like the English lists: a word that is often harmless is not a sign of a changed meaning.
const WORDS: Record<EuropeanLanguage, Record<Cue, string>> = {
  de: {
    functionWords: "der die das den dem des ein eine einen einem einer eines und oder aber denn dass zu zum zur in im ins an am ans auf aus bei beim " +
      "mit von vom nach für um über unter vor durch gegen als wie so ist sind war waren bin bist seid sein wird werden wurde wurden hat haben habe " +
      "hast habt hatte hatten ich du er sie es wir ihr mich dich sich uns euch ihm ihn ihnen mein meine dein deine seine unser da doch mal ja auch",
    roles: "ich du er sie wir ihr mich dich ihn uns euch mir dir ihm ihnen mein dein sein unser",
    modals: "kann kannst können könnt könnte könnten muss musst müssen müsst musste soll sollst sollen sollte sollten darf darfst dürfen dürfte " +
      "will willst wollen wollte möchte möchten mag",
    negation: "nicht nichts nie niemals kein keine keinen keinem keiner keines niemand weder ohne kaum",
    time: "montag dienstag mittwoch donnerstag freitag samstag sonnabend sonntag januar februar märz april mai juni juli august september oktober " +
      "november dezember heute gestern morgen vorgestern übermorgen jetzt bald später früher früh spät abend abends nacht nachts mittag nachmittag " +
      "vormittag mitternacht wochenende täglich wöchentlich jährlich",
    direction: "mehr weniger höher niedriger größer kleiner steigen steigt stieg gestiegen sinken sinkt sank gesunken fallen fällt fiel gefallen " +
      "zunehmen abnehmen links rechts oben unten norden süden osten westen gewinnen gewonnen verlieren verloren erlaubt verboten",
    degree: "nur alle alles jeder jede jedes immer fast ganz genau ungefähr etwa oft selten manchmal viele wenige sehr ziemlich vielleicht wahrscheinlich",
    relations: "weil deshalb deswegen obwohl trotzdem wenn falls bevor nachdem während sondern außer seit zwischen damit sonst ob",
    contrast: "aber jedoch obwohl trotzdem sondern dagegen allerdings",
    cause: "weil deshalb deswegen darum denn daher",
    condition: "wenn falls sofern",
  },
  es: {
    functionWords: "el la los las un una unos unas y o u e de del a al en con por para que se lo le les me te nos os es son era eran fue fueron ser " +
      "está están estar ha han he hay había mi mis tu tus su sus este esta esto ese esa eso como pero si muy ya",
    roles: "yo tú él ella usted ustedes nosotros nosotras vosotros ellos ellas me te le les nos os mi tu su nuestro nuestra",
    modals: "puedo puedes puede podemos pueden podría podrían debo debes debe debemos deben debería quiero quieres quiere quieren quisiera",
    negation: "no nunca jamás nada nadie ningún ninguno ninguna tampoco sin ni apenas",
    time: "lunes martes miércoles jueves viernes sábado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre " +
      "diciembre hoy ayer mañana anoche anteayer ahora luego pronto tarde temprano noche mediodía medianoche madrugada",
    direction: "más menos sube suben subir subió baja bajan bajar bajó aumenta aumentar aumentó disminuye disminuir disminuyó arriba abajo " +
      "izquierda derecha norte sur oeste mayor menor mejor peor gana ganar ganó pierde perder perdió permitido prohibido",
    degree: "solo solamente todo toda todos todas cada siempre casi exactamente aproximadamente muchos muchas pocos pocas algunos algunas " +
      "demasiado bastante quizás quizá probablemente",
    relations: "porque aunque entonces embargo mientras cuando hasta desde antes después entre excepto salvo sino además según",
    contrast: "pero aunque embargo sino mientras",
    cause: "porque entonces causa razón",
    condition: "si salvo siempre",
  },
  fr: {
    functionWords: "le la les l un une des du de d au aux et ou à en dans sur sous avec pour par que qu qui se s ce cette ces est sont était être a ont ai as " +
      "avait je j tu il elle on nous vous ils elles me m te t lui leur y mon ton son ma ta sa mes tes ses notre votre ne n mais si comme très c",
    roles: "je tu il elle on nous vous ils elles me te lui leur leurs mon ton son ma ta sa notre votre nos vos",
    modals: "peux peut pouvons pouvez peuvent pourrait pourrais dois doit devons devez doivent devrait devrais faut faudrait veux veut voulez veulent " +
      "voudrais voudrait",
    negation: "pas jamais rien aucun aucune sans ni non",
    time: "lundi mardi mercredi jeudi vendredi samedi dimanche janvier février mars avril mai juin juillet août septembre octobre novembre décembre " +
      "aujourd'hui hier demain maintenant bientôt tard tôt soir matin nuit midi minuit après-midi week-end",
    direction: "plus moins monte monter monté descend descendre baisse baisser baissé augmente augmenter augmenté diminue diminuer haut bas gauche " +
      "droite nord sud ouest meilleur pire gagne gagner gagné perd perdre perdu permis interdit",
    degree: "seulement tout tous toute toutes chaque toujours presque exactement environ beaucoup peu plusieurs quelques trop assez peut-être probablement souvent",
    relations: "parce car donc quoique malgré pourtant cependant quand lorsque pendant avant après depuis jusqu entre sauf sinon tandis",
    contrast: "mais pourtant cependant malgré quoique tandis",
    cause: "parce car donc puisque",
    condition: "si sinon sauf",
  },
};

// The endings a verb, noun or adjective changes by. Two forms count as one word when only these differ.
const ENDINGS: Record<EuropeanLanguage, Set<string>> = {
  de: new Set(["", ...list("e en er es em n s t st te ten test tet et r m ens est")]),
  es: new Set(["", ...list("s es o a os as e en an on ar er ir ado ada ados adas ido ida idos idas aba aban ia ian ando iendo i amos emos imos")]),
  fr: new Set(["", ...list("s e es x nt ent er ez ees ais ait aient ant ons r t is it ir")]),
};
const INFLECTED: Record<EuropeanLanguage, RegExp> = {
  de: /(?:en|er|es|em|te|st|t|e)$/, es: /(?:s|n|o|a)$/, fr: /(?:s|x|nt|er|ez|ee|ait)$/,
};

const folded = (text: string) => new Set(list(text).map(fold));
export const EUROPEAN = Object.fromEntries((Object.keys(WORDS) as EuropeanLanguage[]).map((language) => [
  language, Object.fromEntries(Object.entries(WORDS[language]).map(([cue, words]) => [cue, folded(words)])),
])) as Record<EuropeanLanguage, Record<Cue, Set<string>>>;
// For the service: every list folded, with the number words
export const europeanCues = () => Object.fromEntries((Object.keys(WORDS) as EuropeanLanguage[]).map((language) => [language, {
  ...Object.fromEntries(Object.entries(EUROPEAN[language]).map(([cue, words]) => [cue, [...words]])),
  numbers: [...NUMBERS[language]], inflected: INFLECTED[language].source,
}]));

export const isInflected = (word: string, language: EuropeanLanguage) => word.length >= 4 && INFLECTED[language].test(word);
export function sameEuropeanStem(a: string, b: string, language: EuropeanLanguage): boolean {
  let shared = 0;
  while (shared < a.length && a[shared] === b[shared]) shared++;
  // Try shorter stems too: "gehst"/"geht" share "geh", not "gehs"
  for (let stem = shared; a !== b && stem >= Math.max(2, shared - 2); stem--) {
    if (ENDINGS[language].has(a.slice(stem)) && ENDINGS[language].has(b.slice(stem))) return true;
  }
  return false;
}
// How a word is said, roughly: two spellings with the same result cannot be told apart by ear. Vowels count,
// unlike in English, because these languages write them as they sound.
const SOUNDS: Record<EuropeanLanguage, [RegExp, string][]> = {
  es: [[/ch/g, "C"], [/h/g, ""], [/v/g, "b"], [/ll/g, "y"], [/qu(?=[ei])/g, "k"], [/gu(?=[ei])/g, "G"], [/g(?=[ei])/g, "j"],
    [/c(?=[ei])|z/g, "s"], [/c/g, "k"], [/x/g, "ks"], [/^r|(?<=[nls])r/g, "R"], [/rr/g, "R"], [/y$/, "i"], [/([^R])\1+/g, "$1"]],
  de: [[/sch/g, "S"], [/chs/g, "ks"], [/ph|v/g, "f"], [/th|dt/g, "t"], [/ck|q(?=u)/g, "k"], [/tz|ts|c(?=[ei])/g, "z"], [/x/g, "ks"],
    [/c(?!h)/g, "k"], [/ai|ay|ey/g, "ei"], [/aeu|oi|oy/g, "eu"], [/ieh|ih|ie/g, "i"], [/(?<=[aeiou])h(?![aeiou])/g, ""], [/y/g, "u"],
    [/aa/g, "a"], [/ee/g, "e"], [/oo/g, "o"], [/d$/, "t"], [/b$/, "p"], [/g$/, "k"], [/([^aeiou])\1+/g, "$1"]],
  fr: [[/ph/g, "f"], [/ch/g, "S"], [/gn/g, "N"], [/h/g, ""], [/qu|q/g, "k"], [/eau|au/g, "o"], [/gu(?=[eiy])/g, "G"], [/ge(?=[ao])|g(?=[eiy])/g, "j"],
    [/(?<=[aeiouy])s(?=[aeiouy])/g, "z"], [/c(?=[eiy])|ss/g, "s"], [/c/g, "k"], [/t(?=ion)/g, "s"],
    [/(?:ain|ein|aim|yn|ym|im|in)(?![aeiouy])/g, "I"], [/(?:en|em|am|an)(?![aeiouymn])/g, "A"], [/(?:on|om)(?![aeiouymnAIO])/g, "O"],
    [/(?:es|[xstdpze])$/, ""],
    [/ai|ei/g, "e"], [/oeu/g, "eu"], [/y/g, "i"], [/(.)\1+/g, "$1"]],
};
export const europeanSound = (word: string, language: EuropeanLanguage) =>
  SOUNDS[language].reduce((text, [pattern, by]) => text.replace(pattern, by), fold(word).replace(/[^a-z]/g, ""));
// French words run into the next one: j'ai, l'école, qu'il
export const isElided = (word: string, language: EuropeanLanguage) =>
  language === "fr" && /^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)'\p{L}/u.test(word);
