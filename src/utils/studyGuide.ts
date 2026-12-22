import type { VideoInsights, VideoOverview, InsightWord } from "./type";

// A real vocabulary word such as "constructor" must never resolve to Object.prototype.
export function ownEntries<T>(values?: Record<string, T>): Record<string, T> {
  return Object.assign(Object.create(null), values);
}

export const guideTime = (start?: number) => {
  if (start == null || !Number.isFinite(start) || start < 0) return "";
  const seconds = Math.floor(start);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export function guideProgress(overview: VideoOverview, answered: number[]) {
  const count = overview.sentenceCount ?? 0;
  const done = new Set(answered.filter((i) => Number.isInteger(i) && i >= 0 && i < count));
  return {
    done,
    complete: count > 0 && done.size === count,
    checks: overview.checks?.filter(({ index }) => done.has(index)) ?? [],
    terms: overview.key_vocabulary?.filter(({ index }) => index !== undefined && done.has(index)) ?? [],
  };
}

const normalize = (word: string) => word.toLowerCase().replace(/[’‘]/g, "'").trim().replace(/\s+/g, " ");

export function containsTerm(line: string, term: string) {
  const word = normalize(term);
  if (!word) return false;
  // Match complete English tokens, but allow particles next to a Japanese term.
  const left = /^[a-z0-9]/.test(word) ? "(?:^|[^a-z0-9])" : "";
  const right = /[a-z0-9]$/.test(word) ? "(?![a-z0-9])" : "";
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(left + escaped + right).test(normalize(line));
}

const FUNCTION_WORDS = new Set(
  ("a an the this that these those i you he she it we they me him her us them my your his its our their " +
    "am is are was were be been being do does did done have has had having will would shall should can " +
    "could may might must and or but so because if then than as of to in on at by for with from into " +
    "about over under again not no nor very too just only also there here what which who whom whose when " +
    "where why how all any both each few more most other some such own same s t don isn aren wasn weren " +
    "one two three four five six seven eight nine ten").split(" ")
);

export interface VocabularyEntry extends InsightWord {
  id: string;
  sentence: number;
  key: boolean;
  missed: boolean;
  reference?: boolean;
}

interface VocabularySource {
  insights: VideoInsights | null;
  sentences: { transcript: string; answered: boolean; missed: string[]; typed?: string }[];
}

export function collectVocabulary({ insights, sentences }: VocabularySource): VocabularyEntry[] {
  const entries = new Map<string, VocabularyEntry>();
  const add = (word: InsightWord, sentence: number, key = false) => {
    const row = sentences[sentence];
    if (!row?.answered || !containsTerm(row.transcript, word.word)) return;
    const surface = normalize(word.word);
    const id = `${sentence}:${surface}`;
    const existing = entries.get(id);
    const missed = row.missed.some((token) => containsTerm(surface, token));
    if (existing && !word.meaning) return;
    entries.set(id, { ...existing, ...word, sentence, id, missed, key: key || !!existing?.key });
  };
  for (const term of insights?.overview?.key_vocabulary ?? []) {
    // Use the exact indexed occurrence. Old unnumbered rows must be unambiguous,
    // otherwise they could attach a different sense or reveal an unattempted line.
    let index = term.index;
    if (index === undefined) {
      const matches = sentences.flatMap((line, i) =>
        (term.example ? normalize(line.transcript) === normalize(term.example) : containsTerm(line.transcript, term.word))
          ? [i]
          : []
      );
      if (matches.length === 1) index = matches[0];
    }
    if (index !== undefined) add({ word: term.word, meaning: term.meaning }, index, true);
  }
  sentences.forEach((line, index) => {
    if (!line.answered) return;
    insights?.sentences?.[index]?.words?.forEach((word) => add(word, index));
    for (const word of line.missed) {
      if (!FUNCTION_WORDS.has(normalize(word))) add({ word, meaning: "" }, index);
    }
  });
  // Retain distinct senses and distinct missed sentences. Repeated correct encounters
  // with exactly the same meaning need only one example.
  const seen = new Set<string>();
  return [...entries.values()]
    .sort((a, b) => Number(b.key) - Number(a.key) || a.sentence - b.sentence)
    .filter((entry) => {
      const sense = JSON.stringify([normalize(entry.word), entry.meaning]);
      if (!entry.missed && seen.has(sense)) return false;
      seen.add(sense);
      return true;
    });
}
