// English word forms shared by the skill counts and the types of difference
export const FUNCTION_WORDS = new Set((
  "a an the to of in on at for from with by as into onto about than and or but so if " +
  "is am are was were be been being do does did have has had will would can could shall should may might must " +
  "it its he him his her she they them their we us our you your i me my this that these those there"
).split(" "));
export const ENDING = /(?:ies|es|s|ed|ing)$/;
export const CONTRACTION = /(?:n't|'re|'ve|'ll|'m|'d|'s)$/;

export const cleanWord = (word: string) => word.normalize("NFKC").toLowerCase().replace(/[’‘`´ʼ]/g, "'")
  .replace(/^[^\p{L}\p{N}$€£¥%+−-]+|[^\p{L}\p{N}\p{M}%°]+$/gu, "");
export const isLatinWord = (word: string) => /^[a-z][a-z'-]*$/.test(word);

export function sameStem(a: string, b: string): boolean {
  if (a === b || !isLatinWord(a) || !isLatinWord(b)) return false;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return short.length >= 2 && (
    long.replace(ENDING, "") === short ||
    long.replace(/(?:d|s)$/, "") === short ||
    long.replace(/ies$/, "y") === short ||
    long.replace(/ing$/, "e") === short ||
    long.replace(/([a-z])\1(?:ing|ed)$/, "$1") === short
  );
}
