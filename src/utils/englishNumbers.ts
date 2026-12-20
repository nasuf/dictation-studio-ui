// Spoken forms are scoring keys only. Keep each key attached to its original
// display token, including when a single number stands for several words.
type Unit = { key: string; token: number };

const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion"];
const ORDINALS = [
  "zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
  "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth",
];
const currency = new Map([["$", "dollar"], ["£", "pound"], ["€", "euro"]]);
const scales = new Set(["hundred", ...SCALES.slice(1)]);
const small = new Set([...ONES.slice(1), ...TENS.slice(2)]);
const plurals = TENS.map((s) => s.slice(0, -1) + "ies");
const numeric = new Set([
  ...ONES, ...small, ...scales, ...ORDINALS, ...plurals.slice(2),
  ...ORDINALS.slice(3).map((term) => term + "s"),
  ...TENS.slice(2).flatMap((term) => [term.slice(0, -1) + "ieth", term.slice(0, -1) + "ieths"]),
  "half", "halves", "quarter", "quarters", "hundredth",
]);
const unitWords = new Set([
  "point", "minus", "plus", "negative", "percent", "dollar", "dollars", "pound", "pounds", "euro", "euros", "cent", "cents",
  "kg", "g", "lb", "lbs", "cm", "mm", "km", "mph", "ft", "m", "kilo", "kilos", "year", "years", "hour", "hours",
  "day", "days", "minute", "minutes", "second", "seconds", "liters", "litres", "feet", "miles", "degrees", "degree",
]);
const sizeUnits = new Map([
  ["kg", "kilogram"], ["g", "gram"], ["km", "kilometer"], ["cm", "centimeter"], ["mm", "millimeter"], ["°", "degree"],
]);

// Unsigned integers with at most 12 digits. Bounded expansion keeps alignment
// tractable and avoids silently rounding account numbers or long identifiers.
function cardinal(n: number): string[] {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], "hundred", ...(n % 100 ? cardinal(n % 100) : [])];
  const words: string[] = [];
  for (let scale = 0; n; scale++, n = Math.floor(n / 1000)) {
    const group = n % 1000;
    if (group) words.unshift(...cardinal(group), ...(scale ? [SCALES[scale]] : []));
  }
  return words;
}

function ordinal(n: number): string[] {
  if (n < 20) return [ORDINALS[n]];
  if (n === 100) return ["one", "hundredth"];
  const tens = TENS[Math.floor(n / 10)];
  return n % 10 ? [tens, ORDINALS[n % 10]] : [tens.slice(0, -1) + "ieth"];
}

function ordinalSuffix(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}

// Called before stripping punctuation: 1.6, 16, -16, 16% and $16 are distinct.
// Unsupported forms remain opaque rather than losing the decimal point or sign.
export function numericKeys(part: string): string[] | undefined {
  if (part === "%") return ["percent"];
  if (part === "+") return ["plus"];
  if (part === "−") return ["minus"];
  if (part === "°") return ["degrees"];
  if (!/\d/.test(part)) return;
  const text = part.replace(/^['"“([]+|[.,!?;:'"”\])]+$/g, "").replace(/⁄/g, "/");
  // Keep a compact sum distinct from a single concatenated number or a range.
  const sum = /^(0|[1-9]\d{0,8})\+(0|[1-9]\d{0,8})$/.exec(text);
  if (sum) return [...cardinal(Number(sum[1])), "plus", ...cardinal(Number(sum[2]))];
  const rank = /^([1-9]\d?|100)(st|nd|rd|th)$/.exec(text);
  if (rank && rank[2] === ordinalSuffix(+rank[1])) return ordinal(+rank[1]);
  const decade = /^([2-9])0'?s$/.exec(text);
  if (decade) return [plurals[+decade[1]]];

  const fraction = /^([1-9]\d?)\/([1-9]\d?)(?:(st|nd|rd|th)s?)?$/.exec(text);
  if (fraction) {
    const [, top, bottom, suffix] = fraction;
    const n = Number(top), d = Number(bottom);
    if (d <= 1 || (suffix && suffix !== ordinalSuffix(d))) return [text];
    const denominator = d === 2 ? [n === 1 ? "half" : "halves"] : d === 4 ? ["quarter"] : ordinal(d);
    if (n !== 1 && d !== 2) denominator[denominator.length - 1] += "s";
    return [...cardinal(n), ...denominator];
  }

  const measured = /^([+−-]?(?:[0-9,.]+))(kg|g|km|cm|mm|°)$/.exec(text);
  if (measured) {
    const keys = numericKeys(measured[1]);
    if (keys) return [...keys, sizeUnits.get(measured[2])! + (measured[1] === "1" ? "" : "s")];
  }
  const quantity = /^([+−-]?)([$£€]?)(0|[1-9]\d{0,11}|[1-9]\d{0,2}(?:,\d{3}){1,3})?(?:\.(\d{1,12}))?(%?)$/.exec(text);
  if (!quantity) return /^[+−$£€.,:/%\d-]+$/.test(text) || /^\d+\.\d+\p{L}+$/u.test(text) ? [text] : undefined;
  const [, sign, symbol, integer, decimals, percent] = quantity;
  if (symbol && percent) return [text];
  const number = Number((integer || "0").replace(/,/g, ""));
  const words = cardinal(number);
  if (sign) words.unshift(sign === "+" ? "plus" : "minus");
  if (decimals) words.push("point", ...Array.from(decimals, (digit) => ONES[+digit]));
  if (percent) words.push("percent");
  const money = currency.get(symbol);
  if (money) words.push(number === 1 && !decimals ? money : money + "s");
  return words;
}

// Keep legacy tokenization for text containing CJK characters.
export function smallNumberKeys(word: string): string[] {
  const rank = /^(\d+)(?:st|nd|rd|th)$/.exec(word);
  if (rank && +rank[1] > 0 && +rank[1] <= 10) return ordinal(+rank[1]);
  if (/^(0|[1-9]\d?|100|1000)$/.test(word)) return cardinal(+word);
  return [word];
}

export function normalizeSpokenNumbers(units: Unit[], tokens: string[]): Unit[] {
  const result: Unit[] = [];
  for (let i = 0; i < units.length; i++) {
    const unit = units[i], prev = units[i - 1], next = units[i + 1];
    const { key, token } = unit;
    const nextKey = next?.key;
    // Preserve the distinction between two separate written values (100 30)
    // and a single number (130), even when expansion would yield identical words.
    if (prev && prev.token !== token && /^\d(?:[\d,]*\d)?$/.test(tokens[prev.token]) && /^\d/.test(tokens[token])) {
      result.push({ key: "separate:" + key, token });
      continue;
    }
    if (prev && numericWord(prev.key) && sizeUnits.has(key)) {
      const singular = prev.key === "one" && !numericWord(units[i - 2]?.key) && units[i - 2]?.key !== "point";
      result.push({ key: sizeUnits.get(key)! + (singular ? "" : "s"), token });
      continue;
    }
    // English sometimes drops "one" after a determiner ("the last hundred years").
    if (key === "hundred" && !numericWord(prev?.key) && prev?.key !== "a" && !/\d/.test(tokens[token])) {
      result.push({ key: "one", token });
    }
    // "A hundred", "one hundred" and "100".
    if (key === "a" && (scales.has(nextKey) || nextKey === "half" || nextKey === "quarter" || nextKey === "third")) {
      result.push({ key: "one", token });
      continue;
    }
    // The British "and" in a number. Do not omit an "and" separating two
    // values such as "100 and 5" or "one hundred and two hundred".
    if (key === "and" && scales.has(prev?.key) && small.has(nextKey) &&
      (!scales.has(units[i + 2]?.key) || (prev.key === "hundred" && SCALES.includes(units[i + 2].key))) &&
      !/\d|[,;:]$/.test(tokens[prev.token]) && !/\d/.test(tokens[next.token])) continue;

    // "Seventeen hundred" and "twenty twenty-four". Do not reinterpret two
    // separate written figures (such as "20 24") as a year.
    const head = key === "twenty" ? 20 : ONES.indexOf(key);
    if (head >= 10 && next && prev?.key !== "point" &&
      !/\d|[,;:]$/.test(tokens[token]) && !/\d/.test(tokens[next.token])) {
      if (nextKey === "hundred") {
        const words = cardinal(head * 100);
        result.push(...words.map((word, j) => ({ key: word, token: j === words.length - 1 ? next.token : token })));
        i++;
        continue;
      }
      if (head >= 11 && (TENS.includes(nextKey) || ONES.indexOf(nextKey) >= 10)) {
        result.push(...cardinal(head * 100).map((word) => ({ key: word, token })));
        continue;
      }
    }
    // The currency noun is singular inside a compound modifier.
    if (!currency.has(tokens[token][0]) && prev?.token === token && scales.has(prev.key) &&
        (key === "pound" || key === "dollar" || key === "euro")) {
      result.push({ key: key + "s", token });
      continue;
    }
    result.push(unit);
  }
  return result;
}

export function numericWord(key: string | undefined): boolean {
  return !!key && (numeric.has(key) || key.startsWith("separate:") || /\d/.test(key));
}

export function changesMeaning(words: string[], i: number): boolean {
  const key = words[i];
  if (["not", "no", "never"].includes(key)) return true;
  const adjacentNumber = numericWord(words[i - 1]) || numericWord(words[i + 1]);
  if (key === "and") return numericWord(words[i - 1]) && numericWord(words[i + 1]);
  if (unitWords.has(key) || /^(?:kilo|centi|milli)?(?:metre|meter|gram)s?$/.test(key)) return adjacentNumber;
  return numericWord(key);
}
